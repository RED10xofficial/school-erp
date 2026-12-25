import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { childDiary, DIARY_KINDS, diaryPlaces, saveDiary, teacherDiary } from './diary-store';

const FEATURE = 'diary';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

/** A real calendar day: 2026-02-30 is refused. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const ms = Date.parse(v);
    return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
  });

/** Empty text removes the entry. */
const saveInput = z.object({ kind: z.enum(DIARY_KINDS), date: day, text: z.string().trim().max(500) });

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_DATE: [422, 'Choose another day'],
  NO_SCHOOL: [422, 'There is no school on that day'],
  NOT_ASSIGNED: [403, 'You do not teach this class'],
  NOT_FOUND: [404, 'Not found'],
  NOT_SET: [422, 'Choose a child first'],
  FROZEN: [403, 'Student access is frozen'],
  NOT_LINKED: [403, 'Not linked to this student'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

const getPlaces = async (c: Ctx) => c.json({ data: await diaryPlaces(c.env.KV, c.get('userId')) });

async function getDiary(c: Ctx) {
  const result = await teacherDiary(c.env.KV, c.get('userId'), c.req.param('placeId') ?? '');
  return result.ok ? c.json(result.data) : fail(c, 'read', result.code);
}

async function putDiary(c: Ctx) {
  const parsed = saveInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return fail(c, 'save', 'VALIDATION_ERROR');
  const { kind, date, text } = parsed.data;
  const placeId = c.req.param('placeId') ?? '';
  const userId = c.get('userId');
  const result = await saveDiary(c.env.KV, userId, placeId, kind, date, text);
  if (!result.ok) return fail(c, 'save', result.code);
  await appendAuditEvent(c.env.KV, {
    actorUserId: userId,
    action: `${FEATURE}.${text ? 'save' : 'remove'}`,
    meta: { place: placeId, kind, date },
  });
  logFeatureSuccess(c, FEATURE, 'save');
  return c.json({ ok: true });
}

async function getChildDiary(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child_read', 'NOT_SET');
  const result = await childDiary(c.env.KV, c.get('userId'), studentId);
  return result.ok ? c.json(result.data) : fail(c, 'child_read', result.code);
}

export function registerDiaryRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/diary', ...teacher, getPlaces);
  app.get('/v1/teacher/diary/:placeId', ...teacher, getDiary);
  app.put('/v1/teacher/diary/:placeId', ...teacher, putDiary);

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/diary', ...parent, getChildDiary);
}
