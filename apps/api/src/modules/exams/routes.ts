import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { adminExamTimetable, childExams, saveExamTimetable, teacherExams } from './exam-timetable-store';
import {
  gradeSettings,
  MAX_AREAS,
  saveGradeSettings,
  saveTeacherGrades,
  SCALES,
  teacherGrades,
  type GradeScale,
} from './other-grades-store';
import { reportCardsHtml, type PrintLanguage } from './report-card-html';
import {
  adminReportCards,
  adminReportClasses,
  childReportCards,
  decideReportCards,
  prepareReportCards,
  printableCards,
  reportSettings,
  saveReportSettings,
} from './report-card-store';

const FEATURE = 'exams';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** A real calendar day: 2026-02-30 is refused. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const ms = Date.parse(v);
    return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(v);
  });

const timetableBody = z.object({
  sittings: z
    .array(
      z
        .object({ subject_id: z.string(), date: day, start: time, end: time, note: z.string().trim().max(80).default('') })
        .refine((s) => s.start < s.end),
    )
    .max(60),
});

const settingsBody = z.object({
  school_name: z.string().trim().max(120),
  address: z.string().trim().max(200),
  principal_user_id: z.string().nullable(),
});

const decisionBody = z.object({ prepared_at: z.string() });

const gradeSettingsBody = z.object({
  areas: z.array(z.object({ id: z.string().nullable(), name: z.string().trim().min(1).max(40) })).max(MAX_AREAS),
  scale: z.enum(Object.keys(SCALES) as [GradeScale, ...GradeScale[]]),
});

const gradesBody = z.object({
  students: z
    .array(z.object({ student_id: z.string(), grades: z.record(z.string().max(40), z.string().max(2).nullable()) }))
    .min(1)
    .max(200)
    .refine((rows) => new Set(rows.map((r) => r.student_id)).size === rows.length),
});

const FAILURES = {
  VALIDATION_ERROR: [422, 'Invalid request'],
  BAD_SUBJECT: [422, 'The class does not learn a chosen subject'],
  BAD_PRINCIPAL: [422, 'Choose an active office account'],
  OVERLAP: [422, 'Two exams are at the same time'],
  NO_MARKS: [409, 'No marks are published for this exam'],
  APPROVED: [409, 'These report cards are approved'],
  CHANGED: [409, 'Something changed in the meantime'],
  DUPLICATE_AREA: [422, 'Two areas have the same name'],
  NOT_CLASS_TEACHER: [403, 'Only for class teachers'],
  NOT_PRINCIPAL: [403, 'Only the principal can do this'],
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

const param = (c: Ctx, name: string) => c.req.param(name) ?? '';
const language = (c: Ctx): PrintLanguage => (c.req.query('lang') === 'ml' ? 'ml' : 'en');

async function parseBody<T>(c: Ctx, schema: z.ZodType<T, z.ZodTypeDef, unknown>): Promise<T | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action, meta });
  logFeatureSuccess(c, FEATURE, action);
}

// --- Exam timetable ---

async function getTimetable(c: Ctx) {
  const view = await adminExamTimetable(c.env.KV, param(c, 'examId'));
  return view ? c.json(view) : fail(c, 'timetable_view', 'NOT_FOUND');
}

async function putTimetable(c: Ctx) {
  const body = await parseBody(c, timetableBody);
  if (!body) return fail(c, 'timetable_update', 'VALIDATION_ERROR');
  const [examId, classId] = [param(c, 'examId'), param(c, 'classId')];
  const result = await saveExamTimetable(c.env.KV, examId, classId, body.sittings);
  if (!result.ok) return fail(c, 'timetable_update', result.code);
  await audit(c, 'exam_timetable.update', { exam_id: examId, class_id: classId, exams: String(body.sittings.length) });
  return getTimetable(c);
}

async function getChildExams(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child_exams', 'NOT_SET');
  const result = await childExams(c.env.KV, c.get('userId'), studentId);
  return result.ok ? c.json({ today: result.today, data: result.data }) : fail(c, 'child_exams', result.code);
}

// --- Report cards ---

const getSettings = async (c: Ctx) => c.json(await reportSettings(c.env.KV, c.get('userId')));

async function putSettings(c: Ctx) {
  const body = await parseBody(c, settingsBody);
  if (!body) return fail(c, 'report_settings', 'VALIDATION_ERROR');
  const result = await saveReportSettings(c.env.KV, c.get('userId'), body);
  if (!result.ok) return fail(c, 'report_settings', result.code);
  await audit(c, 'report_card.settings', { principal_user_id: body.principal_user_id ?? '' });
  return getSettings(c);
}

async function getClasses(c: Ctx) {
  const data = await adminReportClasses(c.env.KV, param(c, 'examId'));
  return data ? c.json({ data }) : fail(c, 'report_classes', 'NOT_FOUND');
}

async function getCards(c: Ctx) {
  const view = await adminReportCards(c.env.KV, param(c, 'examId'), param(c, 'divisionId'));
  return view ? c.json(view) : fail(c, 'report_view', 'NOT_FOUND');
}

async function postPrepare(c: Ctx) {
  const [examId, divisionId] = [param(c, 'examId'), param(c, 'divisionId')];
  const result = await prepareReportCards(c.env.KV, examId, divisionId);
  if (!result.ok) return fail(c, 'report_prepare', result.code);
  await audit(c, 'report_card.prepare', { exam_id: examId, division_id: divisionId, cards: String(result.cards) });
  return getCards(c);
}

async function postDecision(c: Ctx, action: 'approve' | 'withdraw') {
  const body = await parseBody(c, decisionBody);
  if (!body) return fail(c, `report_${action}`, 'VALIDATION_ERROR');
  const [examId, divisionId] = [param(c, 'examId'), param(c, 'divisionId')];
  const result = await decideReportCards(c.env.KV, c.get('userId'), examId, divisionId, action, body.prepared_at);
  if (!result.ok) return fail(c, `report_${action}`, result.code);
  await audit(c, `report_card.${action}`, { exam_id: examId, division_id: divisionId });
  return getCards(c);
}

async function getPrint(c: Ctx) {
  const found = await printableCards(c.env.KV, param(c, 'examId'), param(c, 'divisionId'), c.req.query('student_id'));
  if (!found) return fail(c, 'report_print', 'NOT_FOUND');
  logFeatureSuccess(c, FEATURE, 'report_print', { cards: found.cards.length });
  return c.json({ html: reportCardsHtml(found.cards, found.settings, language(c)) });
}

async function getChildCards(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child_reports', 'NOT_SET');
  const result = await childReportCards(c.env.KV, c.get('userId'), studentId);
  return result.ok ? c.json({ data: result.data }) : fail(c, 'child_reports', result.code);
}

async function getChildPrint(c: Ctx) {
  const studentId = c.get('session').activeStudentId;
  if (!studentId) return fail(c, 'child_print', 'NOT_SET');
  const result = await childReportCards(c.env.KV, c.get('userId'), studentId);
  if (!result.ok) return fail(c, 'child_print', result.code);
  const [examId, divisionId] = [param(c, 'examId'), param(c, 'divisionId')];
  // Only what the list shows, so a draft or another child's card cannot be asked for.
  const card = result.data.find((r) => r.exam_id === examId && r.division_id === divisionId);
  const found = card && (await printableCards(c.env.KV, examId, divisionId, studentId));
  if (!found) return fail(c, 'child_print', 'NOT_FOUND');
  logFeatureSuccess(c, FEATURE, 'child_print');
  return c.json({ html: reportCardsHtml([card], found.settings, language(c)) });
}

// --- Grades beyond exams (F54) ---

async function putGradeSettings(c: Ctx) {
  const body = await parseBody(c, gradeSettingsBody);
  if (!body) return fail(c, 'grade_settings', 'VALIDATION_ERROR');
  const result = await saveGradeSettings(c.env.KV, body);
  if (!result.ok) return fail(c, 'grade_settings', result.code);
  await audit(c, 'other_grades.settings', { areas: String(body.areas.length), scale: body.scale });
  return c.json(result.settings);
}

async function getTeacherGrades(c: Ctx) {
  const result = await teacherGrades(c.env.KV, c.get('userId'), param(c, 'examId'));
  return result.ok ? c.json(result.view) : fail(c, 'grades_view', result.code);
}

async function putTeacherGrades(c: Ctx) {
  const body = await parseBody(c, gradesBody);
  if (!body) return fail(c, 'grades_save', 'VALIDATION_ERROR');
  const examId = param(c, 'examId');
  const result = await saveTeacherGrades(c.env.KV, c.get('userId'), examId, body.students);
  if (!result.ok) return fail(c, 'grades_save', result.code);
  await audit(c, 'other_grades.save', {
    exam_id: examId,
    division_id: result.division_id,
    students: String(body.students.length),
  });
  return getTeacherGrades(c);
}

export function registerExamRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.get('/v1/admin/exam-timetables/:examId', ...admin, getTimetable);
  app.put('/v1/admin/exam-timetables/:examId/classes/:classId', ...admin, putTimetable);
  app.get('/v1/admin/other-grades/settings', ...admin, async (c) => c.json(await gradeSettings(c.env.KV)));
  app.put('/v1/admin/other-grades/settings', ...admin, putGradeSettings);
  app.get('/v1/admin/report-cards/settings', ...admin, getSettings);
  app.put('/v1/admin/report-cards/settings', ...admin, putSettings);
  app.get('/v1/admin/report-cards/:examId', ...admin, getClasses);
  app.get('/v1/admin/report-cards/:examId/:divisionId', ...admin, getCards);
  app.get('/v1/admin/report-cards/:examId/:divisionId/print', ...admin, getPrint);
  app.post('/v1/admin/report-cards/:examId/:divisionId/prepare', ...admin, postPrepare);
  app.post('/v1/admin/report-cards/:examId/:divisionId/approve', ...admin, (c) => postDecision(c, 'approve'));
  app.post('/v1/admin/report-cards/:examId/:divisionId/withdraw', ...admin, (c) => postDecision(c, 'withdraw'));

  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;
  app.get('/v1/teacher/exams', ...teacher, async (c) => c.json(await teacherExams(c.env.KV, c.get('userId'))));

  app.get('/v1/teacher/other-grades/:examId', ...teacher, getTeacherGrades);
  app.put('/v1/teacher/other-grades/:examId', ...teacher, putTeacherGrades);

  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  app.get('/v1/linked-contact/exams', ...parent, getChildExams);
  app.get('/v1/linked-contact/report-cards', ...parent, getChildCards);
  app.get('/v1/linked-contact/report-cards/:examId/:divisionId/print', ...parent, getChildPrint);
}
