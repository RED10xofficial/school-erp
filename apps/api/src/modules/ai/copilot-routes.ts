import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { todayIst } from '../fees/fees-store';
import { listClassesWithDivisions } from '../roster/roster-store';
import { getAiFlag, setAiFlag } from './consent-store';
import { checkCommand, splitCommand } from './copilot-guard';
import { copilotProvider, intentSchema, type CopilotIntent } from './copilot-provider';
import {
  answerQuestion,
  approveProposal,
  createProposal,
  previewReach,
  rejectProposal,
  resolveScope,
  type CopilotAction,
} from './copilot-store';

const FEATURE = 'copilot';
const FLAG = 'ff_admin_copilot';
const COMMAND_MAX = 300;
const TITLE_MAX = 80;

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const flagBody = z.object({ enabled: z.boolean() });
const messageBody = z.object({ message: z.string().trim().min(1).max(8000) });
const approveBody = z.object({
  title: z.string(),
  body: z.string(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
});

const FAILURES = {
  VALIDATION_ERROR: [422, 'Check the details and try again'],
  COPILOT_DISABLED: [403, 'The admin copilot is turned off'],
  AI_UNAVAILABLE: [503, 'The admin copilot is not available right now'],
  AI_PROVIDER_ERROR: [502, 'The admin copilot could not answer. Try again later'],
  NOT_FOUND: [404, 'Proposal not found'],
  PROPOSAL_EXPIRED: [410, 'This proposal has expired. Ask again'],
  PROPOSAL_CLOSED: [409, 'This proposal has already been handled'],
  NO_MATCHING_STUDENTS: [422, 'No students with overdue fees match'],
} as const;

/** Codes only: what the admin typed is never logged or audited. */
function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

async function parseBody<T>(c: Ctx, schema: z.ZodType<T>): Promise<T | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action, meta });
}

async function getSettings(c: Ctx) {
  const flag = await getAiFlag(c.env.KV, FLAG);
  return c.json({ ...flag, provider: copilotProvider(c.env)?.name ?? null });
}

async function putSettings(c: Ctx) {
  const body = await parseBody(c, flagBody);
  if (!body) return fail(c, 'settings', 'VALIDATION_ERROR');
  await setAiFlag(c.env.KV, body.enabled, FLAG);
  await audit(c, 'ai.copilot_settings', { enabled: String(body.enabled) });
  logFeatureSuccess(c, FEATURE, 'settings', { enabled: body.enabled });
  return getSettings(c);
}

/** Draft text comes from what the admin typed after the colon, never from the provider. */
function draftFrom(content: string, isEvent: boolean) {
  const [first = '', ...rest] = content.split('\n');
  const title = first.trim().slice(0, TITLE_MAX);
  if (!isEvent) return { title, body: content };
  return { title, body: first.trim().length > TITLE_MAX ? content : rest.join('\n').trim() };
}

function toAction(
  intent: Exclude<CopilotIntent, { kind: 'question' | 'unclear' }>,
  scope: Pick<CopilotAction, 'class_id' | 'division_id' | 'class_label'>,
): CopilotAction | null {
  if (intent.kind === 'fee_reminder') {
    return { type: 'fee_reminder', min_days_overdue: intent.min_days_overdue, ...scope };
  }
  if (intent.kind === 'event') return { type: 'event', holiday: intent.holiday, ...scope };
  if (intent.audience === 'teachers') {
    return scope.class_id ? null : { type: 'announce', audience: 'all_teachers', ...scope };
  }
  const audience = scope.division_id ? 'division' : scope.class_id ? 'class' : 'school';
  return { type: 'announce', audience, ...scope };
}

async function postMessage(c: Ctx) {
  if (!(await getAiFlag(c.env.KV, FLAG)).enabled) return fail(c, 'message', 'COPILOT_DISABLED');
  const provider = copilotProvider(c.env);
  if (!provider) return fail(c, 'message', 'AI_UNAVAILABLE');
  const body = await parseBody(c, messageBody);
  if (!body) return fail(c, 'message', 'VALIDATION_ERROR');

  const { command, content } = splitCommand(body.message);
  const clarify = (reason: string) => {
    logFeatureSuccess(c, FEATURE, 'message', { outcome: reason });
    return c.json({ kind: 'clarify', reason });
  };
  if (!command) return clarify('not_understood');
  if (command.length > COMMAND_MAX) return clarify('too_long');
  const check = await checkCommand(c.env.KV, command);
  if (check !== 'ok') return clarify(check);

  const classes = await listClassesWithDivisions(c.env.KV);
  let intent: CopilotIntent;
  try {
    intent = intentSchema.parse(
      await provider.interpret({
        command,
        today: todayIst(),
        classes: classes.map((k) => ({ name: k.name, divisions: k.divisions.map((d) => d.name) })),
      }),
    );
  } catch {
    return fail(c, 'message', 'AI_PROVIDER_ERROR');
  }
  if (intent.kind === 'unclear') return clarify(intent.reason);

  const scope = resolveScope(classes, intent);
  if (!scope) return clarify('class_not_found');

  if (intent.kind === 'question') {
    const data = await answerQuestion(c.env.KV, intent.topic, scope);
    logFeatureSuccess(c, FEATURE, 'message', { outcome: 'answer', topic: intent.topic });
    return c.json({ kind: 'answer', topic: intent.topic, class_label: scope.class_label, data });
  }

  const action = toAction(intent, scope);
  if (!action) return clarify('need_audience');
  const reach = await previewReach(c.env.KV, action);
  if (action.type === 'fee_reminder' && !reach?.delivered) return clarify('no_overdue');
  const proposal = await createProposal(c.env.KV, c.get('userId'), action);
  await audit(c, 'ai.copilot_propose', { proposal_id: proposal.id, type: action.type });
  logFeatureSuccess(c, FEATURE, 'message', { outcome: 'proposal', type: action.type });
  return c.json({
    kind: 'proposal',
    proposal: {
      id: proposal.id,
      expires_at: proposal.expires_at,
      action,
      reach,
      draft: {
        ...draftFrom(content, action.type === 'event'),
        start_date: intent.kind === 'event' ? intent.start_date : null,
        end_date: intent.kind === 'event' ? intent.end_date : null,
      },
    },
  });
}

async function postApprove(c: Ctx) {
  if (!(await getAiFlag(c.env.KV, FLAG)).enabled) return fail(c, 'approve', 'COPILOT_DISABLED');
  const body = await parseBody(c, approveBody);
  if (!body) return fail(c, 'approve', 'VALIDATION_ERROR');
  const id = c.req.param('proposalId') ?? '';
  const result = await approveProposal(c.env.KV, c.get('userId'), id, body);
  if (!result.ok) return fail(c, 'approve', result.code);

  const { action, result_id, delivered_count } = result;
  await audit(c, 'ai.copilot_execute', { proposal_id: id, type: action.type, result_id });
  if (action.type !== 'event') {
    // Same record as one sent from the Announcements page, so that log stays complete.
    await audit(c, 'admin_announce.create', {
      announcement_id: result_id,
      audience: action.type === 'fee_reminder' ? 'fee_overdue' : action.audience,
      delivered_count: String(delivered_count),
      via: 'copilot',
    });
  }
  logFeatureSuccess(c, FEATURE, 'approve', { type: action.type, result_id });
  return c.json({ type: action.type, result_id, delivered_count });
}

/** Works while the switch is off: saying no must always be possible. */
async function postReject(c: Ctx) {
  const id = c.req.param('proposalId') ?? '';
  const result = await rejectProposal(c.env.KV, c.get('userId'), id);
  if (!result.ok) return fail(c, 'reject', result.code);
  await audit(c, 'ai.copilot_reject', { proposal_id: id, type: result.row.action.type });
  logFeatureSuccess(c, FEATURE, 'reject');
  return c.body(null, 204);
}

export function registerCopilotRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const base = '/v1/admin/copilot';

  app.get(`${base}/settings`, ...admin, getSettings);
  app.put(`${base}/settings`, ...admin, putSettings);
  app.post(
    `${base}/messages`,
    ...admin,
    rateLimit({ windowSecs: 60, maxRequests: 20, keyPrefix: 'rl:copilot' }),
    postMessage,
  );
  app.post(
    `${base}/proposals/:proposalId/approve`,
    ...admin,
    rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:copilot_approve' }),
    postApprove,
  );
  app.post(`${base}/proposals/:proposalId/reject`, ...admin, postReject);
}
