import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { familyChanges } from '../staff-leave/cover-store';
import {
  adminTimetable,
  childTimetable,
  getSettings,
  saveSettings,
  saveTimetable,
  teacherTimetable,
} from './timetable-store';

const FEATURE = 'timetable';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const day = z.number().int().min(1).max(7);

const settingsBody = z.object({
  days: z
    .array(day)
    .min(1)
    .refine((days) => new Set(days).size === days.length),
  periods: z
    .array(z.object({ id: z.string().optional(), start: time, end: time }))
    .max(15)
    // In order, and none starts before the one above it has ended.
    .refine((rows) => rows.every((p, i) => p.start < p.end && (i === 0 || rows[i - 1]!.end <= p.start)))
    .refine((rows) => {
      const ids = rows.flatMap((p) => p.id ?? []);
      return new Set(ids).size === ids.length;
    }),
});

const slotsBody = z.object({
  slots: z.array(z.object({ day, period_id: z.string(), subject_id: z.string() })).max(7 * 15),
});

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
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

async function putSettings(c: Ctx) {
  const parsed = settingsBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return fail(c, 'settings', 'VALIDATION_ERROR');
  const settings = await saveSettings(c.env.KV, parsed.data);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'timetable.settings',
    meta: { days: settings.days.join(','), periods: String(settings.periods.length) },
  });
  logFeatureSuccess(c, FEATURE, 'settings');
  return c.json(settings);
}

async function getDivisionTimetable(c: Ctx) {
  const view = await adminTimetable(c.env.KV, c.req.param('divisionId') ?? '');
  return view ? c.json(view) : fail(c, 'view', 'NOT_FOUND');
}

async function putDivisionTimetable(c: Ctx) {
  const parsed = slotsBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return fail(c, 'update', 'VALIDATION_ERROR');
  const divisionId = c.req.param('divisionId') ?? '';
  const result = await saveTimetable(c.env.KV, divisionId, parsed.data.slots);
  if (!result.ok) return fail(c, 'update', result.code);
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'timetable.update',
    meta: { division_id: divisionId, lessons: String(parsed.data.slots.length) },
  });
  logFeatureSuccess(c, FEATURE, 'update');
  return getDivisionTimetable(c);
}

async function getChildTimetable(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child', 'NOT_SET');
  const result = await childTimetable(c.env.KV, c.get('userId'), studentId);
  if (!result.ok) return fail(c, 'child', result.code);
  // F40: lessons this week that another teacher takes.
  const changes = await familyChanges(c.env.KV, result.division_id);
  return c.json({ days: result.days, lessons: result.lessons, changes });
}

export function registerTimetableRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/timetable', ...admin, async (c) => c.json(await getSettings(c.env.KV)));
  app.put('/v1/admin/timetable', ...admin, putSettings);
  app.get('/v1/admin/timetable/:divisionId', ...admin, getDivisionTimetable);
  app.put('/v1/admin/timetable/:divisionId', ...admin, putDivisionTimetable);

  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/timetable', ...teacher, async (c) =>
    c.json(await teacherTimetable(c.env.KV, c.get('userId'))),
  );

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/timetable', ...parent, getChildTimetable);
}
