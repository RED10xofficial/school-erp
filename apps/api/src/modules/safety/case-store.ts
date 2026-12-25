/**
 * F46 — reported chat messages and concerns sent to the school (KV). Both are a "case": the office
 * handles it, answers, and the person who wrote it reads the answer in the app.
 *
 * Who may read a case (DPDP: only people who need it): the person who wrote it and the office. A
 * serious one is for the principal alone, once the school has chosen a principal. Never the teacher
 * or guardian it is about, and never the child's other guardian.
 */
import type { Env } from '../../env';
import { withKeyLock } from '../../lib/key-lock';
import { getChatThread, authorizeThreadRead, threadMessages, type ChatMessageRecord, type ChatSenderRole } from '../chat/chat-store';
import { childrenOfContact, ownLink } from '../data-requests/data-request-store';
import { copyFiles, dropFiles, type FileRef } from '../files/file-store';
import { principalUserId } from '../exams/report-card-store';
import { collectExpired, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import {
  findLinkedContactByUserId,
  findTeacherByUserId,
  getClass,
  getDivision,
  getStudent,
  getSubject,
} from '../roster/roster-store';

export const REPORT_TOPICS = ['rude', 'unsafe', 'private', 'other'] as const;
export const CONCERN_TOPICS = ['teaching', 'bullying', 'safety', 'staff', 'bus', 'fees', 'other'] as const;
export type ReportTopic = (typeof REPORT_TOPICS)[number];
export type ConcernTopic = (typeof CONCERN_TOPICS)[number];
export type CaseStatus = 'new' | 'handling' | 'closed' | 'cancelled';

/** A copy, because the chat may be deleted before the case is answered. Holds no names. */
type CopiedMessage = Pick<ChatMessageRecord, 'id' | 'sender_user_id' | 'sender_role' | 'body' | 'created_at' | 'files'>;

export type SchoolCase = {
  id: string;
  kind: 'report' | 'concern';
  topic: ReportTopic | ConcernTopic;
  from_user_id: string;
  from_role: ChatSenderRole;
  contact_id: string | null;
  student_id: string;
  details: string;
  principal_only: boolean;
  status: CaseStatus;
  created_at: string;
  /** The school's own target for an answer. */
  due_at: string;
  closed_at: string | null;
  replies: { text: string; at: string }[];
  /** The family was not satisfied with the answer and asked the principal. */
  escalated_at: string | null;
  report: { thread_id: string; subject_id: string; message_id: string; messages: CopiedMessage[] } | null;
};

const REPLY_DAYS = 14;
const SERIOUS_REPLY_DAYS = 3;
const MAX_OPEN_PER_USER = 10;
/** Messages copied before and after the reported one, so that it can be understood. */
const AROUND = 2;
/** Answered cases shown in the office list; every open one is shown. */
const CLOSED_SHOWN = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

const itemKey = (id: string) => `case:item:${id}`;
const userKey = (userId: string) => `case:user:${userId}:ids`;
const studentKey = (studentId: string) => `case:student:${studentId}:ids`;
const OPEN_KEY = 'case:open:ids';
/** Newest first by the day they were closed. */
const CLOSED_KEY = 'case:closed:ids';

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}
const getIds = async (kv: KVNamespace, key: string) => (await getJson<string[]>(kv, key)) ?? [];
const getCase = (kv: KVNamespace, id: string) => getJson<SchoolCase>(kv, itemKey(id));
const save = (kv: KVNamespace, row: SchoolCase) => kv.put(itemKey(row.id), JSON.stringify(row));

const prependId = (kv: KVNamespace, key: string, id: string) =>
  withKeyLock(key, async () => {
    const ids = await getIds(kv, key);
    if (!ids.includes(id)) await kv.put(key, JSON.stringify([id, ...ids]));
  });
const dropIds = (kv: KVNamespace, key: string, ids: string[]) => withKeyLock(key, () => dropFromIndex(kv, key, ids));

async function loadCases(kv: KVNamespace, ids: string[]): Promise<SchoolCase[]> {
  const rows = await Promise.all(ids.map((id) => getCase(kv, id)));
  return rows.filter((row): row is SchoolCase => row != null);
}

const isOpen = (row: SchoolCase) => row.status === 'new' || row.status === 'handling';
const dueFrom = (from: Date, serious: boolean) =>
  new Date(from.getTime() + (serious ? SERIOUS_REPLY_DAYS : REPLY_DAYS) * DAY_MS).toISOString();

type Failure =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'NOT_LINKED'
  | 'OWN_MESSAGE'
  | 'ALREADY_REPORTED'
  | 'TOO_MANY_OPEN'
  | 'NOT_OPEN'
  | 'NOT_ESCALATABLE';
type Result = { ok: true; row: SchoolCase } | { ok: false; code: Failure };
const failed = (code: Failure) => ({ ok: false as const, code });

// --- The person who writes ---

type NewCase = Pick<
  SchoolCase,
  'kind' | 'topic' | 'from_user_id' | 'from_role' | 'contact_id' | 'student_id' | 'details' | 'principal_only' | 'report'
>;

function addCase(kv: KVNamespace, input: NewCase): Promise<Result> {
  // One at a time for each person, so that a double tap does not send it twice.
  return withKeyLock(`case:add:${input.from_user_id}`, async () => {
    const own = await loadCases(kv, await getIds(kv, userKey(input.from_user_id)));
    if (input.report && own.some((r) => r.report?.message_id === input.report!.message_id && r.status !== 'cancelled')) {
      return failed('ALREADY_REPORTED');
    }
    if (own.filter(isOpen).length >= MAX_OPEN_PER_USER) return failed('TOO_MANY_OPEN');
    const now = new Date();
    const row: SchoolCase = {
      id: `case_${crypto.randomUUID().slice(0, 12)}`,
      ...input,
      status: 'new',
      created_at: now.toISOString(),
      due_at: dueFrom(now, input.principal_only),
      closed_at: null,
      replies: [],
      escalated_at: null,
    };
    await save(kv, row);
    await prependId(kv, OPEN_KEY, row.id);
    await prependId(kv, userKey(row.from_user_id), row.id);
    await prependId(kv, studentKey(row.student_id), row.id);
    return { ok: true as const, row };
  });
}

/** Anyone who can read the chat may report a message of someone else in it. */
export async function reportMessage(
  kv: KVNamespace,
  who: { userId: string; activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null },
  input: { thread_id: string; message_id: string; reason: ReportTopic; note: string },
): Promise<Result> {
  const thread = await getChatThread(kv, input.thread_id);
  if (!thread) return failed('NOT_FOUND');
  const access = await authorizeThreadRead(kv, { ...who, thread });
  if (!access.ok) return failed(access.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN');
  const messages = await threadMessages(kv, thread.id, input.message_id, AROUND);
  const reported = messages.find((m) => m.id === input.message_id);
  if (!reported) return failed('NOT_FOUND');
  if (reported.sender_user_id === who.userId) return failed('OWN_MESSAGE');
  const teacher = who.activeMode === 'Teacher';
  const contact = teacher ? null : await findLinkedContactByUserId(kv, who.userId);
  return addCase(kv, {
    kind: 'report',
    topic: input.reason,
    from_user_id: who.userId,
    from_role: teacher ? 'SubjectTeacher' : 'LinkedContact',
    contact_id: contact?.id ?? null,
    student_id: thread.student_id,
    details: input.note,
    principal_only: input.reason === 'unsafe',
    report: {
      thread_id: thread.id,
      subject_id: thread.subject_id,
      message_id: reported.id,
      messages: messages.map(({ id, sender_user_id, sender_role, body, created_at }) => ({
        id,
        sender_user_id,
        sender_role,
        body,
        created_at,
      })),
    },
  });
}

/** F47 — gives the case its own copies of the files in the reported messages. */
export async function keepReportedFiles(env: Env, row: SchoolCase): Promise<void> {
  const { report } = row;
  if (!report) return;
  const messages = await threadMessages(env.KV, report.thread_id, report.message_id, AROUND);
  const copies = new Map<string, FileRef[]>();
  for (const { id, files } of messages) {
    if (files?.length) copies.set(id, await copyFiles(env, files, { kind: 'case', id: row.id }));
  }
  if (copies.size === 0) return;
  await change(env.KV, row.id, (latest) => ({
    ...latest,
    report: latest.report && {
      ...latest.report,
      messages: latest.report.messages.map((m) => ({ ...m, files: copies.get(m.id) })),
    },
  }));
}

/** Also for a child whose access is paused: withdrawing consent must not take away the right to complain. */
export async function sendConcern(
  kv: KVNamespace,
  userId: string,
  input: { student_id: string; topic: ConcernTopic; details: string; serious: boolean },
): Promise<Result> {
  const contact = await findLinkedContactByUserId(kv, userId);
  if (!contact || !(await ownLink(kv, contact.id, input.student_id))) return failed('NOT_LINKED');
  return addCase(kv, {
    kind: 'concern',
    topic: input.topic,
    from_user_id: userId,
    from_role: 'LinkedContact',
    contact_id: contact.id,
    student_id: input.student_id,
    details: input.details,
    principal_only: input.serious,
    report: null,
  });
}

/** The answer was given without the principal, so the family can still ask them, once. */
const canEscalate = (row: SchoolCase) =>
  row.status === 'closed' && !row.principal_only && row.from_role === 'LinkedContact' && !row.escalated_at;

async function toOwnRow(kv: KVNamespace, row: SchoolCase) {
  return {
    id: row.id,
    kind: row.kind,
    topic: row.topic,
    student_name: (await getStudent(kv, row.student_id))?.name ?? '',
    details: row.details,
    message: row.report?.messages.find((m) => m.id === row.report!.message_id)?.body || null,
    principal_only: row.principal_only,
    status: row.status,
    created_at: row.created_at,
    due_at: row.due_at,
    replies: row.replies,
    can_cancel: row.status === 'new',
    can_escalate: canEscalate(row),
  };
}

/** Each person sees only what they wrote themselves, in the role they are using now. */
export async function ownCases(kv: KVNamespace, userId: string, mode: 'Teacher' | 'LinkedContact') {
  const role: ChatSenderRole = mode === 'Teacher' ? 'SubjectTeacher' : 'LinkedContact';
  const [rows, contact, principal] = await Promise.all([
    getIds(kv, userKey(userId)).then((ids) => loadCases(kv, ids)),
    mode === 'LinkedContact' ? findLinkedContactByUserId(kv, userId) : null,
    principalUserId(kv),
  ]);
  const children = contact ? await childrenOfContact(kv, contact.id) : [];
  // An answer may tell about the child, so a guardian who lost access no longer reads it.
  const allowed = new Set(children.map((c) => c.student.id));
  const own = rows.filter((r) => r.from_role === role && (role === 'SubjectTeacher' || allowed.has(r.student_id)));
  return {
    children: children.map(({ student }) => ({ student_id: student.id, name: student.name })),
    /** Without a principal, a serious case is read by the office. */
    has_principal: principal !== null,
    data: await Promise.all(own.map((row) => toOwnRow(kv, row))),
  };
}

const change = (kv: KVNamespace, id: string, edit: (row: SchoolCase) => SchoolCase | Failure | Promise<SchoolCase | Failure>) =>
  withKeyLock(itemKey(id), async (): Promise<Result> => {
    const row = await getCase(kv, id);
    if (!row) return failed('NOT_FOUND');
    const next = await edit(row);
    if (typeof next === 'string') return failed(next);
    await save(kv, next);
    if (isOpen(row) !== isOpen(next)) {
      await prependId(kv, isOpen(next) ? OPEN_KEY : CLOSED_KEY, id);
      await dropIds(kv, isOpen(next) ? CLOSED_KEY : OPEN_KEY, [id]);
    }
    return { ok: true, row: next };
  });

export const cancelCase = (kv: KVNamespace, userId: string, id: string) =>
  change(kv, id, (row) => {
    if (row.from_user_id !== userId) return 'NOT_FOUND';
    if (row.status !== 'new') return 'NOT_OPEN';
    return { ...row, status: 'cancelled', closed_at: new Date().toISOString() };
  });

export const escalateCase = (kv: KVNamespace, userId: string, id: string) =>
  change(kv, id, async (row) => {
    if (row.from_user_id !== userId) return 'NOT_FOUND';
    if (!canEscalate(row)) return 'NOT_ESCALATABLE';
    if (!row.contact_id || !(await ownLink(kv, row.contact_id, row.student_id))) return 'NOT_LINKED';
    const now = new Date();
    return {
      ...row,
      status: 'new',
      principal_only: true,
      escalated_at: now.toISOString(),
      closed_at: null,
      due_at: dueFrom(now, true),
    };
  });

// --- Office ---

const maySee = (row: SchoolCase, userId: string, principal: string | null) =>
  !row.principal_only || principal === null || principal === userId;

async function classLabel(kv: KVNamespace, studentId: string) {
  const student = await getStudent(kv, studentId);
  if (!student) return { student_name: '', class_label: '' };
  const [klass, division] = await Promise.all([getClass(kv, student.class_id), getDivision(kv, student.division_id)]);
  return { student_name: student.name, class_label: `${klass?.name ?? ''} ${division?.name ?? ''}`.trim() };
}

/** The list says what it is about and when it is due. Who wrote it, and what, is read by opening one. */
export async function officeCases(kv: KVNamespace, userId: string) {
  const [open, closed, principal] = await Promise.all([
    getIds(kv, OPEN_KEY).then((ids) => loadCases(kv, ids)),
    getIds(kv, CLOSED_KEY).then((ids) => loadCases(kv, ids.slice(0, CLOSED_SHOWN))),
    principalUserId(kv),
  ]);
  open.sort((a, b) => a.due_at.localeCompare(b.due_at));
  const visible = [...open, ...closed].filter((row) => maySee(row, userId, principal));
  return {
    has_principal: principal !== null,
    /** Open cases that only the principal can read. */
    with_principal: open.filter((row) => !maySee(row, userId, principal)).length,
    data: await Promise.all(
      visible.map(async (row) => ({
        id: row.id,
        kind: row.kind,
        topic: row.topic,
        ...(await classLabel(kv, row.student_id)),
        principal_only: row.principal_only,
        escalated: row.escalated_at !== null,
        status: row.status,
        created_at: row.created_at,
        due_at: row.due_at,
      })),
    ),
  };
}

/** A guardian's or teacher's name now; null when the account was erased. */
export async function personName(kv: KVNamespace, userId: string, role: ChatSenderRole): Promise<string | null> {
  return role === 'SubjectTeacher'
    ? ((await findTeacherByUserId(kv, userId))?.display_name ?? null)
    : ((await findLinkedContactByUserId(kv, userId))?.display_name ?? null);
}

/** Null also when it is only for the principal, so that others do not learn that it exists. */
export async function officeCase(kv: KVNamespace, userId: string, id: string) {
  const [row, principal] = await Promise.all([getCase(kv, id), principalUserId(kv)]);
  if (!row || !maySee(row, userId, principal)) return null;
  const contact = row.contact_id ? await findLinkedContactByUserId(kv, row.from_user_id) : null;
  const subject = row.report && (await getSubject(kv, row.report.subject_id));
  return {
    id: row.id,
    kind: row.kind,
    topic: row.topic,
    student_id: row.student_id,
    ...(await classLabel(kv, row.student_id)),
    from: { role: row.from_role, name: await personName(kv, row.from_user_id, row.from_role), phone: contact?.phone ?? null },
    details: row.details,
    principal_only: row.principal_only,
    escalated: row.escalated_at !== null,
    status: row.status,
    created_at: row.created_at,
    due_at: row.due_at,
    closed_at: row.closed_at,
    replies: row.replies,
    report: row.report && {
      thread_id: row.report.thread_id,
      subject_name: subject?.name ?? '',
      messages: await Promise.all(
        row.report.messages.map(async (m) => ({
          id: m.id,
          name: await personName(kv, m.sender_user_id, m.sender_role),
          role: m.sender_role,
          body: m.body,
          files: m.files ?? [],
          created_at: m.created_at,
          reported: m.id === row.report!.message_id,
        })),
      ),
    },
  };
}

export type OfficeAction = { action: 'handle' } | { action: 'to_principal' } | { action: 'answer'; reply: string };

export async function actOnCase(kv: KVNamespace, userId: string, id: string, input: OfficeAction): Promise<Result> {
  const principal = await principalUserId(kv);
  return change(kv, id, (row) => {
    if (!maySee(row, userId, principal)) return 'NOT_FOUND';
    if (!isOpen(row)) return 'NOT_OPEN';
    const now = new Date();
    if (input.action === 'handle') return { ...row, status: 'handling' };
    if (input.action === 'to_principal') {
      // Passing it on never gives more time than it had.
      const due = dueFrom(now, true);
      return { ...row, principal_only: true, due_at: due < row.due_at ? due : row.due_at };
    }
    return {
      ...row,
      status: 'closed',
      closed_at: now.toISOString(),
      replies: [...row.replies, { text: input.reply, at: now.toISOString() }],
    };
  });
}

// --- Deleting ---

/** Answered and cancelled cases closed before the cutoff. An open case is never deleted. */
export async function purgeCases(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(3)) return { deleted: 0, complete: false };
  const expired = await collectExpired<SchoolCase>(
    kv,
    (await getIds(kv, CLOSED_KEY)).reverse(),
    itemKey,
    (row) => row.closed_at ?? row.created_at,
    cutoff,
    budget,
  );
  for (const row of expired.rows) await deleteCase(kv, row);
  if (expired.ids.length > 0) await dropIds(kv, CLOSED_KEY, expired.ids);
  return { deleted: expired.rows.length, complete: expired.complete };
}

async function deleteCase(kv: KVNamespace, row: SchoolCase): Promise<void> {
  await dropIds(kv, userKey(row.from_user_id), [row.id]);
  await dropIds(kv, studentKey(row.student_id), [row.id]);
  await kv.delete(itemKey(row.id));
  await dropFiles(kv, row.report?.messages.flatMap((m) => m.files ?? []));
}

const erasable = (row: SchoolCase) => !row.principal_only;

export async function countStudentCases(kv: KVNamespace, studentId: string): Promise<number> {
  return (await loadCases(kv, await getIds(kv, studentKey(studentId)))).filter(erasable).length;
}

/**
 * F31 — when a child's records are erased. Serious cases stay until their own period ends: the
 * school may have to show the authorities what it was told about a child's safety.
 */
export async function eraseStudentCases(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const id of await getIds(kv, studentKey(studentId))) {
    if (!budget.take(12)) return { deleted, complete: false };
    const row = await getCase(kv, id);
    if (!row || !erasable(row)) continue;
    await dropIds(kv, isOpen(row) ? OPEN_KEY : CLOSED_KEY, [id]);
    await deleteCase(kv, row);
    deleted += 1;
  }
  return { deleted, complete: true };
}
