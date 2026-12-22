import { z } from 'zod';

import { findUserByIdentifier } from '../auth/user-store';
import {
  findLinkedContactByUserId,
  findTeacherByUserId,
  listAllStudents,
  listClassesWithDivisions,
  type LinkedContactRecord,
} from './roster-store';

/** F27 — bulk import. This file only reads: it decides what each row of the file would do. */

// ponytail: Workers allow 1,000 KV operations per request, and a student row can need up to 4 lookups.
// Raise this once the roster moves to D1.
export const IMPORT_CHECK_MAX = 200;
/** Every new account costs a slow password hash, so rows are saved in small batches. */
export const IMPORT_BATCH_MAX = 10;

const cell = z.string().trim().max(200).default('');
const rowNumber = z.number().int().positive();

export const studentRowSchema = z.object({
  row: rowNumber,
  student_name: cell,
  admission_no: cell,
  class: cell,
  division: cell,
  guardian_name: cell,
  guardian_email: cell,
  guardian_phone: cell,
  guardian2_name: cell,
  guardian2_email: cell,
  guardian2_phone: cell,
});
export const teacherRowSchema = z.object({ row: rowNumber, teacher_name: cell, email: cell });

export type StudentRow = z.infer<typeof studentRowSchema>;
export type TeacherRow = z.infer<typeof teacherRowSchema>;

export type ImportErrorCode =
  | 'required'
  | 'email_invalid'
  | 'phone_invalid'
  | 'class_unknown'
  | 'division_unknown'
  | 'duplicate_in_file'
  | 'admission_taken'
  | 'email_in_use'
  | 'account_inactive'
  | 'name_mismatch'
  | 'phone_in_use'
  | 'same_guardian';

export type ImportRowError = { field: string; code: ImportErrorCode };

export type GuardianPlan = {
  name: string;
  email: string;
  phone: string | null;
  /** The parent account that already exists for this email, if any. */
  existing: LinkedContactRecord | null;
};

type Outcome = { row: number; status: 'ready' | 'exists' | 'error'; errors: ImportRowError[] };
export type StudentPlan = Outcome & {
  source: StudentRow;
  class_id: string;
  division_id: string;
  /** Primary guardian first. */
  guardians: GuardianPlan[];
};
export type TeacherPlan = Outcome & { source: TeacherRow };

/** Compares names the way a person would: ignoring case and extra spaces. */
function sameKey(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cleanPhone = (value: string) => value.replace(/[\s()-]/g, '');
const PHONE = /^\+?\d{10,15}$/;

function settle<T extends Outcome>(plan: T): T {
  if (plan.errors.length > 0) plan.status = 'error';
  return plan;
}

export async function planStudents(kv: KVNamespace, rows: StudentRow[]): Promise<StudentPlan[]> {
  const [students, classes] = await Promise.all([
    listAllStudents(kv),
    listClassesWithDivisions(kv),
  ]);
  const enrolled = new Map(students.map((s) => [sameKey(s.admission_no), s]));
  const lookup = await lookUpGuardians(kv, rows);
  const seenAdmission = new Set<string>();

  return rows.map((source) => {
    const plan: StudentPlan = {
      row: source.row,
      status: 'ready',
      errors: [],
      source,
      class_id: '',
      division_id: '',
      guardians: [],
    };
    const fail = (field: string, code: ImportErrorCode) => plan.errors.push({ field, code });

    for (const field of ['student_name', 'admission_no', 'class', 'division'] as const) {
      if (!source[field]) fail(field, 'required');
    }

    const admission = sameKey(source.admission_no);
    if (admission && seenAdmission.has(admission)) fail('admission_no', 'duplicate_in_file');
    seenAdmission.add(admission);

    const current = admission ? enrolled.get(admission) : undefined;
    if (current && plan.errors.length === 0) {
      // Already added, e.g. the same file run twice: skip it. Another name means a mistyped number.
      if (sameKey(current.name) === sameKey(source.student_name))
        return { ...plan, status: 'exists' };
      fail('admission_no', 'admission_taken');
    }

    const klass = classes.find((c) => sameKey(c.name) === sameKey(source.class));
    const division = klass?.divisions.find((d) => sameKey(d.name) === sameKey(source.division));
    if (source.class && !klass) fail('class', 'class_unknown');
    if (klass && source.division && !division) fail('division', 'division_unknown');
    plan.class_id = klass?.id ?? '';
    plan.division_id = division?.id ?? '';

    for (const prefix of ['guardian', 'guardian2'] as const) {
      const input = guardianInput(source, prefix);
      if (prefix === 'guardian2' && !input.name && !input.email && !input.phone) continue;
      if (!input.name) fail(`${prefix}_name`, 'required');
      if (!input.email) fail(`${prefix}_email`, 'required');
      else if (!EMAIL.test(input.email)) fail(`${prefix}_email`, 'email_invalid');
      const phoneOk = PHONE.test(input.phone);
      if (input.phone && !phoneOk) fail(`${prefix}_phone`, 'phone_invalid');

      const found = lookup.get(input.email);
      if (found && input.name && EMAIL.test(input.email)) {
        if (found.blocked) fail(`${prefix}_email`, found.blocked);
        // One email with two names is most likely a typing mistake, and linking the wrong
        // account would show this child to a stranger, so the office must fix the file.
        else if (sameKey(found.name) !== sameKey(input.name))
          fail(`${prefix}_name`, 'name_mismatch');
        else if (phoneOk && !found.existing && lookup.phoneOwner(input.phone) !== input.email) {
          // Phones are also a way to sign in, so two accounts can never share one.
          fail(`${prefix}_phone`, 'phone_in_use');
        }
      }
      if (prefix === 'guardian2' && input.email && input.email === plan.guardians[0]?.email) {
        fail('guardian2_email', 'same_guardian');
      }
      plan.guardians.push({
        ...input,
        phone: input.phone || null,
        existing: found?.existing ?? null,
      });
    }
    return settle(plan);
  });
}

function guardianInput(row: StudentRow, prefix: 'guardian' | 'guardian2') {
  return {
    name: row[`${prefix}_name`],
    email: row[`${prefix}_email`].toLowerCase(),
    phone: cleanPhone(row[`${prefix}_phone`]),
  };
}

type FoundGuardian = {
  name: string;
  existing: LinkedContactRecord | null;
  blocked: ImportErrorCode | null;
};

/** Looks up each email and phone in the file once, however many children share it. */
async function lookUpGuardians(kv: KVNamespace, rows: StudentRow[]) {
  const names = new Map<string, string>();
  const phones = new Map<string, string>();
  for (const row of rows) {
    for (const prefix of ['guardian', 'guardian2'] as const) {
      const g = guardianInput(row, prefix);
      if (!EMAIL.test(g.email)) continue;
      if (g.name && !names.has(g.email)) names.set(g.email, g.name);
      if (PHONE.test(g.phone) && !phones.has(g.phone)) phones.set(g.phone, g.email);
    }
  }
  const found = new Map<string, FoundGuardian>();
  await Promise.all([
    ...[...names].map(async ([email, name]) => {
      const user = await findUserByIdentifier(kv, email);
      if (!user) return void found.set(email, { name, existing: null, blocked: null });
      const contact = await findLinkedContactByUserId(kv, user.id);
      const blocked = !contact
        ? 'email_in_use'
        : contact.status !== 'active'
          ? 'account_inactive'
          : null;
      found.set(email, { name: contact?.display_name ?? name, existing: contact, blocked });
    }),
    ...[...phones.keys()].map(async (phone) => {
      const owner = await findUserByIdentifier(kv, phone);
      if (owner) phones.set(phone, owner.email);
    }),
  ]);
  return {
    get: (email: string) => found.get(email),
    phoneOwner: (phone: string) => phones.get(phone),
  };
}

export async function planTeachers(kv: KVNamespace, rows: TeacherRow[]): Promise<TeacherPlan[]> {
  const seen = new Set<string>();
  const inFile = rows.map((row) => {
    const email = row.email.toLowerCase();
    const repeated = email !== '' && seen.has(email);
    seen.add(email);
    return { row, email, repeated };
  });
  return Promise.all(
    inFile.map(async ({ row, email, repeated }) => {
      const plan: TeacherPlan = {
        row: row.row,
        status: 'ready',
        errors: [],
        source: { ...row, email },
      };
      const fail = (field: string, code: ImportErrorCode) => plan.errors.push({ field, code });
      if (!row.teacher_name) fail('teacher_name', 'required');
      if (!email) fail('email', 'required');
      else if (!EMAIL.test(email)) fail('email', 'email_invalid');
      else if (repeated) fail('email', 'duplicate_in_file');
      if (plan.errors.length > 0) return settle(plan);

      const user = await findUserByIdentifier(kv, email);
      if (!user) return plan;
      const teacher = await findTeacherByUserId(kv, user.id);
      if (!teacher) fail('email', 'email_in_use');
      else if (teacher.status !== 'active') fail('email', 'account_inactive');
      else if (sameKey(teacher.display_name) !== sameKey(row.teacher_name))
        fail('teacher_name', 'name_mismatch');
      else plan.status = 'exists';
      return settle(plan);
    })
  );
}
