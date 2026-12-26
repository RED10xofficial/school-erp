/** F60 — a teacher's AI help for their own class and subject. */
import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { ownAssignment, ownAssignments } from '../homework/homework-store';
import { getClass, getStudent, getSubject, listStudentsInDivision } from '../roster/roster-store';
import { aiConsentFor, getAiFlag } from './consent-store';
import { DIFFICULTIES, MESSAGE_PURPOSES, writeDraft, type DraftRequest } from './drafts';
import { AI_LANGUAGES } from './provider';
import { scrubText } from './redaction';
import { currentAi } from './routes';
import { markBand } from './signals';
import { classInsights, removeTopic, saveTopic, setCorrection, topicResults } from './teacher-store';

const FEATURE = 'ai_teacher';
const DRAFT_MAX = 6000;

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const topic = z.string().trim().min(2).max(120);
const base = { assignment_id: z.string(), language: z.enum(AI_LANGUAGES) };
const draftBody = z.discriminatedUnion('kind', [
  // A chat thread knows its subject, not which of the teacher's classes it belongs to.
  z.object({ kind: z.literal('message'), subject_id: z.string(), language: z.enum(AI_LANGUAGES), purpose: z.enum(MESSAGE_PURPOSES) }),
  z.object({ ...base, kind: z.literal('paper'), topic, difficulty: z.enum(DIFFICULTIES), questions: z.number().int().min(3).max(20) }),
  z.object({ ...base, kind: z.literal('lesson'), topic, minutes: z.number().int().min(15).max(120) }),
  z.object({ ...base, kind: z.literal('remark'), student_id: z.string(), score: z.number().min(0).max(100) }),
]);
const correctionBody = z.object({ hidden: z.boolean(), note: z.string().trim().max(300) });
const topicBody = z
  .object({ topic, struggled: z.number().int().min(0).max(200), total: z.number().int().min(1).max(200) })
  .refine((v) => v.struggled <= v.total);

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  NOT_ASSIGNED: [403, 'This is not your class'],
  NOT_FOUND: [404, 'Not found'],
  TOO_MANY: [409, 'Remove an older topic first'],
  AI_DISABLED: [403, 'The school has not turned on AI help'],
  AI_UNAVAILABLE: [503, 'AI help is not available right now'],
  AI_CONSENT_REQUIRED: [403, 'The primary guardian has not agreed to AI use for this child'],
  AI_NAME_IN_TEXT: [422, 'Take the names out of the topic'],
  AI_PROVIDER_ERROR: [502, 'AI help could not answer. Try again later'],
} as const;
type Failure = keyof typeof FAILURES;

function fail(c: Ctx, action: string, code: Failure) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

async function parseBody<T>(c: Ctx, schema: z.ZodType<T>): Promise<T | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

const assignmentOf = (c: Ctx, id: string) => ownAssignment(c.env.KV, c.get('userId'), id);

async function getTeacherAi(c: Ctx) {
  const [flag, { provider }] = await Promise.all([getAiFlag(c.env.KV), currentAi(c.env)]);
  return c.json({ available: flag.enabled && provider != null, provider: provider?.name ?? null });
}

async function postDraft(c: Ctx) {
  const body = await parseBody(c, draftBody);
  if (!body) return fail(c, 'draft', 'VALIDATION_ERROR');
  const kv = c.env.KV;
  const assignment =
    body.kind === 'message'
      ? (await ownAssignments(kv, c.get('userId'))).find((a) => a.subject_id === body.subject_id)
      : await assignmentOf(c, body.assignment_id);
  if (!assignment) return fail(c, 'draft', 'NOT_ASSIGNED');
  if (!(await getAiFlag(kv)).enabled) return fail(c, 'draft', 'AI_DISABLED');
  const { provider } = await currentAi(c.env);
  if (!provider) return fail(c, 'draft', 'AI_UNAVAILABLE');

  const [klass, subject] = await Promise.all([getClass(kv, assignment.class_id), getSubject(kv, assignment.subject_id)]);
  const about = { subject: subject?.name ?? '', grade: klass?.grade ?? '', language: body.language };
  let request: DraftRequest;
  if (body.kind === 'message') {
    request = { ...about, kind: 'message', purpose: body.purpose };
  } else if (body.kind === 'remark') {
    const student = await getStudent(kv, body.student_id);
    if (!student || student.division_id !== assignment.division_id) return fail(c, 'draft', 'NOT_FOUND');
    // The level says something about this child, so it needs the same consent as the parent helper.
    if ((await aiConsentFor(kv, student.id)).status !== 'accepted') return fail(c, 'draft', 'AI_CONSENT_REQUIRED');
    request = { ...about, kind: 'remark', level: markBand(body.score) };
  } else {
    // The topic is typed text: a child's name in it must not leave. ponytail: Latin-script names only.
    const classmates = await listStudentsInDivision(kv, assignment.division_id);
    const ids = { studentName: '', admissionNo: '', otherNames: classmates.map((s) => s.name) };
    if (scrubText(body.topic, ids) !== body.topic) return fail(c, 'draft', 'AI_NAME_IN_TEXT');
    request =
      body.kind === 'paper'
        ? { ...about, kind: 'paper', topic: body.topic, difficulty: body.difficulty, questions: body.questions }
        : { ...about, kind: 'lesson', topic: body.topic, minutes: body.minutes };
  }

  let draft = '';
  try {
    draft = (await writeDraft(provider, request)).slice(0, DRAFT_MAX);
  } catch {
    // The error may echo the request, so only the code is logged.
  }
  await appendAuditEvent(kv, {
    actorUserId: c.get('userId'),
    action: 'ai.draft',
    meta: { kind: body.kind, provider: provider.name, outcome: draft ? 'ok' : 'provider_error' },
  });
  if (!draft) return fail(c, 'draft', 'AI_PROVIDER_ERROR');
  logFeatureSuccess(c, FEATURE, 'draft', { kind: body.kind });
  return c.json({ draft, provider: provider.name });
}

async function getInsights(c: Ctx) {
  const assignment = await assignmentOf(c, c.req.param('assignmentId') ?? '');
  if (!assignment) return fail(c, 'insights', 'NOT_ASSIGNED');
  const data = await classInsights(c.env.KV, assignment);
  logFeatureSuccess(c, FEATURE, 'insights');
  return c.json({ data });
}

async function putInsight(c: Ctx) {
  const assignment = await assignmentOf(c, c.req.param('assignmentId') ?? '');
  if (!assignment) return fail(c, 'correct', 'NOT_ASSIGNED');
  const body = await parseBody(c, correctionBody);
  if (!body) return fail(c, 'correct', 'VALIDATION_ERROR');
  const student = await getStudent(c.env.KV, c.req.param('studentId') ?? '');
  if (!student || student.division_id !== assignment.division_id) return fail(c, 'correct', 'NOT_FOUND');
  await setCorrection(c.env.KV, student.id, assignment.id, body);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'ai.correct',
    meta: { student_id: student.id, hidden: String(body.hidden) },
  });
  logFeatureSuccess(c, FEATURE, 'correct');
  return c.json(body);
}

async function getTopics(c: Ctx) {
  const assignment = await assignmentOf(c, c.req.param('assignmentId') ?? '');
  if (!assignment) return fail(c, 'topics', 'NOT_ASSIGNED');
  const students = await listStudentsInDivision(c.env.KV, assignment.division_id);
  return c.json({
    data: await topicResults(c.env.KV, assignment.id),
    class_size: students.filter((s) => s.status === 'active').length,
  });
}

async function postTopic(c: Ctx) {
  const assignment = await assignmentOf(c, c.req.param('assignmentId') ?? '');
  if (!assignment) return fail(c, 'topic_save', 'NOT_ASSIGNED');
  const body = await parseBody(c, topicBody);
  if (!body) return fail(c, 'topic_save', 'VALIDATION_ERROR');
  if (!(await saveTopic(c.env.KV, assignment.id, body))) return fail(c, 'topic_save', 'TOO_MANY');
  logFeatureSuccess(c, FEATURE, 'topic_save');
  return getTopics(c);
}

async function deleteTopic(c: Ctx) {
  const assignment = await assignmentOf(c, c.req.param('assignmentId') ?? '');
  if (!assignment) return fail(c, 'topic_delete', 'NOT_ASSIGNED');
  await removeTopic(c.env.KV, assignment.id, c.req.param('topicId') ?? '');
  logFeatureSuccess(c, FEATURE, 'topic_delete');
  return getTopics(c);
}

export function registerTeacherAiRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/ai', ...teacher, getTeacherAi);
  app.post('/v1/teacher/ai/drafts', ...teacher, rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:ai_draft' }), postDraft);
  app.get('/v1/teacher/ai/insights/:assignmentId', ...teacher, getInsights);
  app.put('/v1/teacher/ai/insights/:assignmentId/:studentId', ...teacher, putInsight);
  app.get('/v1/teacher/ai/topics/:assignmentId', ...teacher, getTopics);
  app.post('/v1/teacher/ai/topics/:assignmentId', ...teacher, postTopic);
  app.delete('/v1/teacher/ai/topics/:assignmentId/:topicId', ...teacher, deleteTopic);
}
