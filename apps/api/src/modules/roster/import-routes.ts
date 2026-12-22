import type { Context, Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import {
  IMPORT_BATCH_MAX,
  IMPORT_CHECK_MAX,
  planStudents,
  planTeachers,
  studentRowSchema,
  teacherRowSchema,
} from './import-check';
import { importStudents, importTeachers } from './import-store';

const FEATURE = 'roster_import';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const checkSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('students'),
    rows: z.array(studentRowSchema).min(1).max(IMPORT_CHECK_MAX),
  }),
  z.object({
    kind: z.literal('teachers'),
    rows: z.array(teacherRowSchema).min(1).max(IMPORT_CHECK_MAX),
  }),
]);

/** Sign-in passwords by lower-case email. Used only for accounts this batch creates. */
const passwords = z.record(z.string().min(8).max(200));
const importSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('students'),
    rows: z.array(studentRowSchema).min(1).max(IMPORT_BATCH_MAX),
    passwords,
  }),
  z.object({
    kind: z.literal('teachers'),
    rows: z.array(teacherRowSchema).min(1).max(IMPORT_BATCH_MAX),
    passwords,
  }),
]);

/** Parses the body; the reply never repeats what was sent, since it holds names and passwords. */
async function readBody<T>(c: Ctx, schema: z.ZodType<T, z.ZodTypeDef, unknown>, max: number) {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (parsed.success) return { ok: true as const, body: parsed.data };
  const message = `Send kind (students or teachers) and 1 to ${max} rows of text values`;
  return { ok: false as const, res: c.json({ error: { code: 'VALIDATION_ERROR', message } }, 422) };
}

async function postCheck(c: Ctx) {
  const parsed = await readBody(c, checkSchema, IMPORT_CHECK_MAX);
  if (!parsed.ok) return parsed.res;
  const { body } = parsed;
  const kv = c.env.KV;

  let newEmails: string[];
  let plans;
  if (body.kind === 'students') {
    const students = await planStudents(kv, body.rows);
    newEmails = students
      .filter((p) => p.status === 'ready')
      .flatMap((p) => p.guardians.filter((g) => !g.existing).map((g) => g.email));
    plans = students;
  } else {
    const teachers = await planTeachers(kv, body.rows);
    newEmails = teachers.filter((p) => p.status === 'ready').map((p) => p.source.email);
    plans = teachers;
  }
  logFeatureSuccess(c, FEATURE, 'check', { kind: body.kind, row_count: plans.length });
  return c.json({
    rows: plans.map(({ row, status, errors }) => ({ row, status, errors })),
    new_emails: [...new Set(newEmails)],
  });
}

async function postImport(c: Ctx) {
  const start = Date.now();
  const parsed = await readBody(c, importSchema, IMPORT_BATCH_MAX);
  if (!parsed.ok) return parsed.res;
  const { body } = parsed;
  const kv = c.env.KV;
  const onRowFailed = (row: number, e: unknown) =>
    logFeatureError(c, FEATURE, 'import_row', e, { row });

  const result =
    body.kind === 'students'
      ? await importStudents(kv, body.rows, body.passwords, onRowFailed)
      : await importTeachers(kv, body.rows, body.passwords, onRowFailed);

  const accounts = result.rows.reduce((sum, r) => sum + r.new_emails.length, 0);
  if (accounts > 0 || result.student_ids.length > 0) {
    await appendAuditEvent(kv, {
      actorUserId: c.get('userId'),
      action: `roster.import_${body.kind}`,
      meta: {
        accounts_created: String(accounts),
        ...(result.student_ids.length > 0 ? { student_ids: result.student_ids.join(',') } : {}),
        ...(result.teacher_ids.length > 0 ? { teacher_ids: result.teacher_ids.join(',') } : {}),
      },
    });
  }
  logFeatureSuccess(c, FEATURE, 'import', {
    kind: body.kind,
    created: result.rows.filter((r) => r.status === 'created').length,
    failed: result.rows.filter((r) => r.status === 'failed').length,
    duration_ms: Date.now() - start,
  });
  return c.json({ rows: result.rows });
}

export function registerImportRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  app.post('/v1/admin/roster/import/check', ...admin, postCheck);
  app.post('/v1/admin/roster/import', ...admin, postImport);
}
