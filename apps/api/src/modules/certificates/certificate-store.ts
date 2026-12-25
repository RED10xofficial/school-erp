/**
 * F42 — certificates: a parent asks for one, or the office starts by itself. The office checks the
 * details, which come from the child's record, and issues it with a number. What is printed is kept
 * as it was issued, so a later change of class or name does not change an old certificate.
 *
 * Each certificate has keys of its own instead of a shared list, so two saved at the same moment
 * cannot remove each other from the register.
 */
import { newDatedId } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import { activeSchoolYear, calendarSchoolYear, schoolYearName } from '../../lib/school-year';
import { activeEnrolment } from '../bus/bus-store';
import { childrenOfContact, ownLink } from '../data-requests/data-request-store';
import { schoolHeader } from '../exams/report-card-store';
import { listDuePayments, listStudentDues, remainingPaise, schoolNow, todayIst } from '../fees/fees-store';
import type { ErasedPart, OpBudget } from '../retention/expire';
import { istDate } from '../roster/placements';
import {
  findLinkedContactByUserId,
  getClass,
  getDivision,
  getLinkedContact,
  getStudent,
  linksForStudent,
  type StudentRecord,
} from '../roster/roster-store';

export const CERTIFICATE_TYPES = ['bonafide', 'conduct', 'fee', 'transfer'] as const;
export type CertificateType = (typeof CERTIFICATE_TYPES)[number];

export const FIELD_NAMES = [
  'student_name',
  'guardian_name',
  'date_of_birth',
  'admitted_on',
  'class_label',
  'school_year',
  'left_on',
  'reason',
  'conduct',
  'purpose',
  'remarks',
] as const;
export type FieldName = (typeof FIELD_NAMES)[number];
export type Fields = Partial<Record<FieldName, string>>;
export const DATE_FIELDS: readonly FieldName[] = ['date_of_birth', 'admitted_on', 'left_on'];

/** What each certificate shows, in this order. */
const SHOWN: Record<CertificateType, readonly FieldName[]> = {
  bonafide: ['student_name', 'guardian_name', 'date_of_birth', 'class_label', 'school_year', 'purpose'],
  conduct: ['student_name', 'guardian_name', 'class_label', 'admitted_on', 'left_on', 'conduct', 'purpose'],
  fee: ['student_name', 'guardian_name', 'class_label', 'purpose'],
  transfer: [
    'student_name',
    'guardian_name',
    'date_of_birth',
    'admitted_on',
    'class_label',
    'school_year',
    'left_on',
    'reason',
    'conduct',
    'remarks',
  ],
};

const REQUIRED: Record<CertificateType, readonly FieldName[]> = {
  bonafide: ['student_name', 'class_label', 'school_year'],
  conduct: ['student_name', 'class_label', 'conduct'],
  fee: ['student_name'],
  transfer: ['student_name', 'class_label', 'left_on', 'conduct'],
};

const PREFIX: Record<CertificateType, string> = { bonafide: 'BC', conduct: 'CC', fee: 'FC', transfer: 'TC' };

export type FeeItem = { due_id: string; title: string; paise: number };
export type CertificateStatus = 'open' | 'issued' | 'refused' | 'cancelled' | 'withdrawn';

export type Certificate = {
  id: string;
  type: CertificateType;
  student_id: string;
  /** The guardian who asked; null when the office started it. */
  contact_id: string | null;
  purpose: string;
  /** Fee certificates: the financial year, 1 April to 31 March. */
  fee_year: string | null;
  status: CertificateStatus;
  created_at: string;
  closed_at: string | null;
  closed_by_user_id: string | null;
  /** To the family: a note with the certificate, or why it was refused or withdrawn. */
  reply: string;
  issued: { number: string; on: string; admission_no: string; fields: Fields; fees: FeeItem[] } | null;
};

const PAGE = 50;
const MAX_OPEN = 10;

const ITEM = 'cert:item:';
const OPEN = 'cert:open:';
const studentPrefix = (studentId: string) => `cert:student:${studentId}:`;
const numberKey = (number: string) => `cert:number:${number}`;
const counterKey = (series: string) => `cert:counter:${series}`;

type Fail<C extends string> = { ok: false; code: C };
const failed = <C extends string>(code: C): Fail<C> => ({ ok: false, code });
type Saved = { ok: true; row: Certificate };

/** Read past the request's cache: a save that waited for another one must see what it wrote. */
async function getCertificate(kv: KVNamespace, id: string): Promise<Certificate | null> {
  const raw = await kv.get(`${ITEM}${id}`, { type: 'text' });
  return raw ? (JSON.parse(raw) as Certificate) : null;
}

const save = (kv: KVNamespace, row: Certificate) => kv.put(`${ITEM}${row.id}`, JSON.stringify(row));

async function idsUnder(kv: KVNamespace, prefix: string): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<unknown> = await kv.list({ prefix, cursor });
    ids.push(...page.keys.map((k) => k.name.slice(prefix.length)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return ids;
}

async function load(kv: KVNamespace, ids: string[]): Promise<Certificate[]> {
  const rows = await Promise.all(ids.map((id) => getCertificate(kv, id)));
  return rows.filter((row): row is Certificate => row !== null).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

const ofStudent = async (kv: KVNamespace, studentId: string) => load(kv, await idsUnder(kv, studentPrefix(studentId)));

/** The present financial year and the one before, `2026-27`. */
export function feeYears(today = todayIst()): string[] {
  const start = Number(today.slice(0, 4)) - (today.slice(5) < '04-01' ? 1 : 0);
  return [schoolYearName(start), schoolYearName(start - 1)];
}

/** What the family paid in a financial year, per fee. */
async function paidInYear(kv: KVNamespace, studentId: string, year: string): Promise<FeeItem[]> {
  const from = `${year.slice(0, 4)}-04-01`;
  const to = `${Number(year.slice(0, 4)) + 1}-03-31`;
  const dues = (await listStudentDues(kv, studentId)).filter((d) => d.amount_paid_paise > 0);
  const items = await Promise.all(
    dues.map(async (due) => {
      const payments = await listDuePayments(kv, due.id);
      const paise = payments
        .filter((p) => istDate(p.recorded_at) >= from && istDate(p.recorded_at) <= to)
        .reduce((sum, p) => sum + p.amount_paise, 0);
      return { due_id: due.id, title: due.title, paise };
    }),
  );
  return items.filter((i) => i.paise > 0);
}

/** The last class: the present one, or for a child who left the one before leaving. */
async function lastClass(kv: KVNamespace, student: StudentRecord) {
  const past = student.status === 'active' ? undefined : student.past_classes?.at(-1);
  if (past) return { class_label: past.class_label, school_year: past.school_year, left_on: past.until };
  const [klass, division, year] = await Promise.all([
    getClass(kv, student.class_id),
    getDivision(kv, student.division_id),
    activeSchoolYear(kv),
  ]);
  return {
    class_label: `${klass?.name ?? ''} ${division?.name ?? ''}`.trim(),
    school_year: student.status === 'active' ? year : '',
    left_on: '',
  };
}

// --- Parent ---

const parentRow = (row: Certificate, studentName: string) => ({
  id: row.id,
  type: row.type,
  student_name: studentName,
  purpose: row.purpose,
  fee_year: row.fee_year,
  status: row.status,
  created_at: row.created_at,
  closed_at: row.closed_at,
  reply: row.reply,
  number: row.issued?.number ?? null,
});

type OwnLink = NonNullable<Awaited<ReturnType<typeof ownLink>>>;
/** Guardians see what they asked for. What the office issued by itself goes to the primary guardian. */
const visible = (row: Certificate, link: OwnLink) =>
  row.contact_id === null ? link.is_primary_guardian : row.contact_id === link.linked_contact_id;

const typesFor = (active: boolean, primary: boolean) =>
  CERTIFICATE_TYPES.filter((type) => (type !== 'bonafide' || active) && (type !== 'transfer' || primary));

export async function parentCertificates(kv: KVNamespace, userId: string) {
  const contact = await findLinkedContactByUserId(kv, userId);
  const own = contact ? await childrenOfContact(kv, contact.id) : [];
  const rows = await Promise.all(
    own.map(async ({ student, link }) =>
      (await ofStudent(kv, student.id)).filter((row) => visible(row, link)).map((row) => parentRow(row, student.name)),
    ),
  );
  return {
    children: own.map(({ student, link }) => ({
      student_id: student.id,
      name: student.name,
      types: typesFor(student.status === 'active', link.is_primary_guardian),
    })),
    fee_years: feeYears(),
    data: rows.flat().sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}

export async function askCertificate(
  kv: KVNamespace,
  userId: string,
  input: { student_id: string; type: CertificateType; purpose: string; fee_year: string | null },
): Promise<Saved | Fail<'NOT_LINKED' | 'NOT_ALLOWED' | 'BAD_YEAR' | 'ALREADY_OPEN' | 'TOO_MANY_OPEN'>> {
  const contact = await findLinkedContactByUserId(kv, userId);
  const [link, student] = contact
    ? await Promise.all([ownLink(kv, contact.id, input.student_id), getStudent(kv, input.student_id)])
    : [null, null];
  if (!contact || !link || !student) return failed('NOT_LINKED');
  if (!typesFor(student.status === 'active', link.is_primary_guardian).includes(input.type)) return failed('NOT_ALLOWED');
  const fee_year = input.type === 'fee' ? input.fee_year : null;
  if (input.type === 'fee' && !feeYears().includes(fee_year ?? '')) return failed('BAD_YEAR');

  return withKeyLock(`cert:ask:${student.id}`, async () => {
    const open = (await ofStudent(kv, student.id)).filter((r) => r.status === 'open' && r.contact_id === contact.id);
    if (open.some((r) => r.type === input.type && r.fee_year === fee_year)) return failed('ALREADY_OPEN');
    if (open.length >= MAX_OPEN) return failed('TOO_MANY_OPEN');
    const row = newRow({ type: input.type, student_id: student.id, contact_id: contact.id, purpose: input.purpose, fee_year });
    await add(kv, row);
    await kv.put(`${OPEN}${row.id}`, '1');
    return { ok: true as const, row };
  });
}

function newRow(input: Pick<Certificate, 'type' | 'student_id' | 'contact_id' | 'purpose' | 'fee_year'>): Certificate {
  return {
    id: newDatedId(todayIst()),
    ...input,
    status: 'open',
    created_at: schoolNow().toISOString(),
    closed_at: null,
    closed_by_user_id: null,
    reply: '',
    issued: null,
  };
}

async function add(kv: KVNamespace, row: Certificate) {
  await kv.put(`${studentPrefix(row.student_id)}${row.id}`, '1');
  await save(kv, row);
}

/** Ends a request without a certificate. */
async function close(
  kv: KVNamespace,
  id: string,
  by: { userId: string; contactId?: string; status: 'refused' | 'cancelled'; reply: string },
): Promise<Saved | Fail<'NOT_FOUND' | 'NOT_OPEN'>> {
  return withKeyLock(`${ITEM}${id}`, async () => {
    const row = await getCertificate(kv, id);
    if (!row || (by.contactId !== undefined && row.contact_id !== by.contactId)) return failed('NOT_FOUND');
    if (row.status !== 'open') return failed('NOT_OPEN');
    const next: Certificate = {
      ...row,
      status: by.status,
      reply: by.reply,
      closed_at: schoolNow().toISOString(),
      closed_by_user_id: by.userId,
    };
    await save(kv, next);
    await kv.delete(`${OPEN}${id}`);
    return { ok: true as const, row: next };
  });
}

export async function cancelRequest(kv: KVNamespace, userId: string, id: string) {
  const contact = await findLinkedContactByUserId(kv, userId);
  if (!contact) return failed('NOT_FOUND');
  return close(kv, id, { userId, contactId: contact.id, status: 'cancelled', reply: '' });
}

/** The certificate to print, also after the child has left. */
export async function parentPrintable(kv: KVNamespace, userId: string, id: string) {
  const [contact, row] = await Promise.all([findLinkedContactByUserId(kv, userId), getCertificate(kv, id)]);
  const link = contact && row ? await ownLink(kv, contact.id, row.student_id) : null;
  return row && link && visible(row, link) ? printable(kv, row) : null;
}

// --- Office ---

async function adminRow(kv: KVNamespace, row: Certificate) {
  const [student, contact] = await Promise.all([
    getStudent(kv, row.student_id),
    row.contact_id ? getLinkedContact(kv, row.contact_id) : null,
  ]);
  return {
    id: row.id,
    type: row.type,
    student_id: row.student_id,
    student_name: row.issued?.fields.student_name ?? student?.name ?? '',
    admission_no: row.issued?.admission_no ?? student?.admission_no ?? '',
    class_label: row.issued?.fields.class_label ?? (student ? (await lastClass(kv, student)).class_label : ''),
    has_left: student?.status !== 'active',
    asked_by: contact?.display_name ?? null,
    purpose: row.purpose,
    fee_year: row.fee_year,
    status: row.status,
    created_at: row.created_at,
    closed_at: row.closed_at,
    reply: row.reply,
    number: row.issued?.number ?? null,
  };
}

/** Waiting requests, oldest first, and one page of the others, newest first. */
export async function adminCertificates(kv: KVNamespace, filter: { before?: string; studentId?: string }) {
  if (filter.studentId) {
    const rows = await ofStudent(kv, filter.studentId);
    return { waiting: [], data: await Promise.all(rows.map((r) => adminRow(kv, r))), next: null };
  }
  const [openIds, allIds] = await Promise.all([idsUnder(kv, OPEN), idsUnder(kv, ITEM)]);
  const older = allIds
    .sort()
    .reverse()
    .filter((id) => !openIds.includes(id) && (!filter.before || id < filter.before));
  const ids = older.slice(0, PAGE);
  const [open, closed] = await Promise.all([filter.before ? [] : load(kv, openIds), load(kv, ids)]);
  const waiting = open.filter((r) => r.status === 'open').reverse();
  return {
    waiting: await Promise.all(waiting.map((r) => adminRow(kv, r))),
    data: await Promise.all(closed.map((r) => adminRow(kv, r))),
    next: older.length > PAGE ? ids.at(-1)! : null,
  };
}

/** The details as they would be printed now, for the office to check and correct. */
export async function draftCertificate(
  kv: KVNamespace,
  studentId: string,
  type: CertificateType,
  options: { purpose?: string; fee_year?: string | null } = {},
) {
  const student = await getStudent(kv, studentId);
  if (!student) return failed('NOT_FOUND');
  const years = feeYears();
  const fee_year = options.fee_year ?? years[0]!;
  const [last, links, dues, seat, school, fees, earlier] = await Promise.all([
    lastClass(kv, student),
    linksForStudent(kv, studentId),
    listStudentDues(kv, studentId),
    activeEnrolment(kv, studentId),
    schoolHeader(kv),
    type === 'fee' ? paidInYear(kv, studentId, fee_year) : [],
    ofStudent(kv, studentId),
  ]);
  const primary = links.find((l) => l.is_primary_guardian);
  const known: Fields = {
    ...last,
    // Not in the child's record: taken from the last certificate that shows it.
    date_of_birth: earlier.find((r) => r.issued?.fields.date_of_birth)?.issued?.fields.date_of_birth ?? '',
    student_name: student.name,
    guardian_name: primary ? ((await getLinkedContact(kv, primary.linked_contact_id))?.display_name ?? '') : '',
    admitted_on: student.admitted_on ?? '',
    purpose: options.purpose ?? '',
  };
  return {
    ok: true as const,
    draft: {
      type,
      admission_no: student.admission_no,
      has_left: student.status !== 'active',
      fields: Object.fromEntries(SHOWN[type].map((name) => [name, known[name] ?? ''])) as Fields,
      required: REQUIRED[type],
      fee_year: type === 'fee' ? fee_year : null,
      fee_years: [...new Set([...years, fee_year])],
      fees,
      school_name: school.school_name,
      unpaid_paise: dues.reduce((sum, due) => sum + remainingPaise(due), 0),
      bus: seat !== null,
      /** Numbers of the same certificate issued before and still valid. */
      earlier: earlier.flatMap((r) => (r.type === type && r.status === 'issued' ? [r.issued!.number] : [])),
    },
  };
}

/** The next free number of the year, `TC/2026-27/001`. A number is never used twice, also after a withdrawal. */
async function takeNumber(kv: KVNamespace, type: CertificateType, id: string): Promise<string> {
  const series = `${PREFIX[type]}/${calendarSchoolYear()}`;
  let next = Number((await kv.get(counterKey(series), { type: 'text' })) ?? 0) + 1;
  const numbered = () => `${series}/${String(next).padStart(3, '0')}`;
  while (await kv.get(numberKey(numbered()), { type: 'text' })) next += 1;
  await kv.put(numberKey(numbered()), id);
  await kv.put(counterKey(series), String(next));
  return numbered();
}

export type IssueInput = {
  request_id: string | null;
  student_id: string;
  type: CertificateType;
  fields: Fields;
  fee_year: string | null;
  due_ids: string[];
  note: string;
};
type IssueFailure =
  | 'NOT_FOUND'
  | 'NOT_OPEN'
  | 'MISSING_FIELDS'
  | 'BAD_DATES'
  | 'HAS_LEFT'
  | 'ALREADY_ISSUED'
  | 'NO_PAYMENTS'
  | 'BAD_YEAR';

export async function issueCertificate(kv: KVNamespace, userId: string, input: IssueInput): Promise<Saved | Fail<IssueFailure>> {
  // One at a time: the numbers have to follow each other.
  return withKeyLock('cert:issue', () =>
    withKeyLock(`${ITEM}${input.request_id ?? 'new'}`, async () => {
      const request = input.request_id ? await getCertificate(kv, input.request_id) : null;
      if (input.request_id && !request) return failed('NOT_FOUND');
      if (request && request.status !== 'open') return failed('NOT_OPEN');
      const type = request?.type ?? input.type;
      const student = await getStudent(kv, request?.student_id ?? input.student_id);
      if (!student) return failed('NOT_FOUND');
      if (type === 'bonafide' && student.status !== 'active') return failed('HAS_LEFT');

      const fields = Object.fromEntries(SHOWN[type].map((name) => [name, input.fields[name] ?? ''])) as Fields;
      if (REQUIRED[type].some((name) => !fields[name])) return failed('MISSING_FIELDS');
      const { date_of_birth: born, admitted_on: came, left_on: left } = fields;
      if ((born && born >= todayIst()) || (born && came && born >= came) || (came && left && left < came)) {
        return failed('BAD_DATES');
      }
      if (type === 'transfer') {
        const earlier = await ofStudent(kv, student.id);
        if (earlier.some((r) => r.type === 'transfer' && r.status === 'issued')) return failed('ALREADY_ISSUED');
      }
      const fee_year = type === 'fee' ? (input.fee_year ?? request?.fee_year ?? null) : null;
      if (type === 'fee' && ![...feeYears(), request?.fee_year].includes(fee_year)) return failed('BAD_YEAR');
      // The amounts always come from the fee records; the office only chooses which fees to list.
      const fees = fee_year
        ? (await paidInYear(kv, student.id, fee_year)).filter((i) => input.due_ids.includes(i.due_id))
        : [];
      if (type === 'fee' && fees.length === 0) return failed('NO_PAYMENTS');

      const row = request ?? newRow({ type, student_id: student.id, contact_id: null, purpose: fields.purpose ?? '', fee_year });
      const number = await takeNumber(kv, type, row.id);
      const issued: Certificate = {
        ...row,
        fee_year,
        status: 'issued',
        closed_at: schoolNow().toISOString(),
        closed_by_user_id: userId,
        reply: input.note,
        issued: { number, on: todayIst(), admission_no: student.admission_no, fields, fees },
      };
      if (request) {
        await save(kv, issued);
        await kv.delete(`${OPEN}${row.id}`);
      } else {
        await add(kv, issued);
      }
      return { ok: true as const, row: issued };
    }),
  );
}

export const refuseRequest = (kv: KVNamespace, userId: string, id: string, reply: string) =>
  close(kv, id, { userId, status: 'refused', reply });

/** For a mistake: the family can no longer open it, and it stays in the register with its number. */
export async function withdrawCertificate(
  kv: KVNamespace,
  userId: string,
  id: string,
  reason: string,
): Promise<Saved | Fail<'NOT_FOUND' | 'NOT_ISSUED'>> {
  return withKeyLock(`${ITEM}${id}`, async () => {
    const row = await getCertificate(kv, id);
    if (!row) return failed('NOT_FOUND');
    if (row.status !== 'issued') return failed('NOT_ISSUED');
    const next: Certificate = {
      ...row,
      status: 'withdrawn',
      reply: reason,
      closed_at: schoolNow().toISOString(),
      closed_by_user_id: userId,
    };
    await save(kv, next);
    return { ok: true as const, row: next };
  });
}

export type PrintableCertificate = NonNullable<Certificate['issued']> & {
  type: CertificateType;
  fee_year: string | null;
  school_name: string;
  address: string;
};

async function printable(kv: KVNamespace, row: Certificate): Promise<PrintableCertificate | null> {
  if (row.status !== 'issued' || !row.issued) return null;
  const { school_name, address } = await schoolHeader(kv);
  return { ...row.issued, type: row.type, fee_year: row.fee_year, school_name, address };
}

export async function adminPrintable(kv: KVNamespace, id: string) {
  const row = await getCertificate(kv, id);
  return row ? printable(kv, row) : null;
}

/** F31 — requests go; certificates that were issued stay in the school's register. */
export async function eraseStudentCertificates(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const id of await idsUnder(kv, studentPrefix(studentId))) {
    if (!budget.take(4)) return { deleted, complete: false };
    if ((await getCertificate(kv, id))?.issued) continue;
    await kv.delete(`${OPEN}${id}`);
    await kv.delete(`${ITEM}${id}`);
    await kv.delete(`${studentPrefix(studentId)}${id}`);
    deleted += 1;
  }
  return { deleted, complete: true };
}
