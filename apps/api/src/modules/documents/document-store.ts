/**
 * F57 — documents the school asks for (birth certificate, vaccination card, …). The office asks one
 * child, a class or everyone; a guardian sends photos or PDFs; the office accepts them or sends them
 * back with a reason. Only the child's guardians and the office can open them, and each file has a
 * last day.
 *
 * What a child sent is kept under the child. A small note under the request, with the status in the
 * key's metadata, lets the office see a whole class with one read.
 */
import { addDays, newDatedId } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import { schoolNow, todayIst } from '../fees/fees-store';
import { claimFiles, dropFiles, getFileRecord, planFileDeletion, takeFiles, type FileRef } from '../files/file-store';
import { studentLabels } from '../fees/student-labels';
import type { ErasedPart, OpBudget } from '../retention/expire';
import {
  getClass,
  getDivision,
  getStudent,
  linkedContactStudentView,
  listAllStudents,
  type StudentRecord,
} from '../roster/roster-store';

export const DOCUMENT_TYPES = ['birth', 'transfer', 'vaccination', 'marks', 'photo', 'address', 'other'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
/** Months a file is kept after it was accepted; null while the child is at the school. */
export const KEEP_MONTHS = [1, 6, 12, 36, null] as const;
/** After a child has left, whatever period was chosen. Longer than a move can be undone. */
export const DAYS_AFTER_LEAVING = 90;
const PAGE = 50;

export type Audience =
  | { kind: 'all' }
  | { kind: 'class'; class_id: string }
  | { kind: 'division'; division_id: string }
  | { kind: 'student'; student_id: string };

export type DocumentRequest = {
  id: string;
  type: DocumentType;
  /** Only for the type "other". */
  title: string;
  note: string;
  due_on: string | null;
  keep_months: number | null;
  audience: Audience['kind'];
  audience_label: string;
  /** The children at the moment of asking; one who joins later is asked separately. */
  student_ids: string[];
  created_by: string;
  created_at: string;
  closed_at: string | null;
};
type RequestMeta = Pick<DocumentRequest, 'type' | 'title' | 'due_on' | 'audience' | 'audience_label' | 'created_at' | 'closed_at'> & {
  count: number;
};

export type SentStatus = 'sent' | 'accepted' | 'returned';
type Sent = {
  request_id: string;
  student_id: string;
  status: SentStatus;
  /** Ids only: a file name can tell something too, and has to go with the file. */
  files: { id: string }[];
  sent_at: string;
  by_office: boolean;
  checked_at: string | null;
  /** Why it was sent back; seen by the family. */
  reason: string | null;
  delete_on: string | null;
  /** Set when the child leaves the school. */
  left_delete_on: string | null;
};

const GROUP = 'group';
const REQUESTS = 'docs:req:';
const requestKey = (id: string) => `${REQUESTS}${id}`;
const SENT = 'docs:sent:';
const sentKey = (studentId: string, requestId: string) => `${SENT}${studentId}:${requestId}`;
const statusKey = (requestId: string, studentId: string) => `docs:status:${requestId}:${studentId}`;

type Fail<C extends string> = { ok: false; code: C };
const fail = <C extends string>(code: C): Fail<C> => ({ ok: false, code });

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function listKeys<M>(kv: KVNamespace, prefix: string): Promise<{ rest: string; meta: M | undefined }[]> {
  const out: { rest: string; meta: M | undefined }[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<M> = await kv.list<M>({ prefix, cursor });
    out.push(...page.keys.map(({ name, metadata }) => ({ rest: name.slice(prefix.length), meta: metadata })));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

const getRequest = (kv: KVNamespace, id: string) => getJson<DocumentRequest>(kv, requestKey(id));
const getSent = (kv: KVNamespace, studentId: string, requestId: string) => getJson<Sent>(kv, sentKey(studentId, requestId));

async function putRequest(kv: KVNamespace, row: DocumentRequest): Promise<void> {
  const { type, title, due_on, audience, audience_label, created_at, closed_at } = row;
  const metadata: RequestMeta = { type, title, due_on, audience, audience_label, created_at, closed_at, count: row.student_ids.length };
  await kv.put(requestKey(row.id), JSON.stringify(row), { metadata });
}

function addMonths(date: string, months: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCMonth(day.getUTCMonth() + months);
  return day.toISOString().slice(0, 10);
}

const lastDay = (row: Pick<Sent, 'delete_on' | 'left_delete_on'>): string | null =>
  [row.delete_on, row.left_delete_on].filter((d) => d !== null).sort()[0] ?? null;

/** None after the last day, also before the nightly job has deleted them. */
const liveFiles = (row: Sent) => (todayIst() > (lastDay(row) ?? '9999') ? [] : row.files);

/** Saves a child's documents with the plan to delete each file; files left out are deleted. */
async function putSent(kv: KVNamespace, row: Sent, before: Sent | null): Promise<void> {
  const planned = before ? lastDay(before) : null;
  const gone = (before?.files ?? []).filter((old) => !row.files.some((f) => f.id === old.id));
  // The plan first, so that a stopped save never leaves a file without a last day.
  await Promise.all(
    row.files.map((f) => planFileDeletion(kv, f.id, lastDay(row), before?.files.some((o) => o.id === f.id) ? planned : null)),
  );
  await kv.put(sentKey(row.student_id, row.request_id), JSON.stringify(row));
  await kv.put(statusKey(row.request_id, row.student_id), '1', { metadata: { status: row.status } });
  await dropFiles(kv, gone);
  await Promise.all(gone.map((f) => planFileDeletion(kv, f.id, null, planned)));
}

async function deleteSent(kv: KVNamespace, row: Sent): Promise<void> {
  await dropFiles(kv, row.files);
  await Promise.all(row.files.map((f) => planFileDeletion(kv, f.id, null, lastDay(row))));
  await kv.delete(statusKey(row.request_id, row.student_id));
  await kv.delete(sentKey(row.student_id, row.request_id));
}

/** What one child was asked for and has sent. Open first, the soonest last day on top. */
async function documentsOf(kv: KVNamespace, studentId: string) {
  const [group, own, sentKeys] = await Promise.all([
    listKeys<RequestMeta>(kv, `${REQUESTS}${GROUP}.`),
    listKeys<RequestMeta>(kv, `${REQUESTS}${studentId}.`),
    listKeys(kv, `${SENT}${studentId}:`),
  ]);
  const sent = new Set(sentKeys.map((k) => k.rest));
  const ids = [...group.map((k) => ({ ...k, id: `${GROUP}.${k.rest}` })), ...own.map((k) => ({ ...k, id: `${studentId}.${k.rest}` }))]
    // A closed request nobody answered is of no interest any more.
    .filter(({ id, meta }) => sent.has(id) || !meta?.closed_at)
    .map(({ id }) => id);
  const rows = await Promise.all(
    ids.map(async (id) => {
      const [request, row] = await Promise.all([getRequest(kv, id), sent.has(id) ? getSent(kv, studentId, id) : null]);
      if (!request?.student_ids.includes(studentId) || (request.closed_at && !row)) return null;
      const files = row ? await filesOf(kv, row) : [];
      return {
        id,
        type: request.type,
        title: request.title,
        note: request.note,
        due_on: request.due_on,
        keep_months: request.keep_months,
        created_at: request.created_at,
        status: row?.status ?? ('missing' as const),
        can_send: maySend(request, row),
        files,
        reason: row?.reason ?? null,
        sent_at: row?.sent_at ?? null,
        by_office: row?.by_office ?? false,
        checked_at: row?.checked_at ?? null,
        delete_on: row && files.length > 0 ? lastDay(row) : null,
      };
    }),
  );
  const todo = (r: { status: string }) => (r.status === 'missing' || r.status === 'returned' ? 0 : 1);
  return rows
    .filter((r) => r !== null)
    .sort(
      (a, b) =>
        todo(a) - todo(b) ||
        (todo(a) === 0 ? (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') : 0) ||
        b.created_at.localeCompare(a.created_at),
    );
}

async function filesOf(kv: KVNamespace, row: Sent): Promise<FileRef[]> {
  const records = await Promise.all(liveFiles(row).map((f) => getFileRecord(kv, f.id)));
  return records.flatMap((r) => (r ? [{ id: r.id, name: r.name, type: r.type, size: r.size }] : []));
}

/** Until it is accepted; after "sent back" also when the office has closed the request. */
const maySend = (request: DocumentRequest, row: Sent | null) =>
  row?.status === 'returned' || (row?.status !== 'accepted' && !request.closed_at);

// --- Parent ---

export async function childDocuments(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  return access.ok ? { ok: true as const, data: await documentsOf(kv, studentId) } : access;
}

/** For the home page: how many documents the family still has to send. */
export async function documentsToSend(kv: KVNamespace, studentId: string) {
  const open = (await documentsOf(kv, studentId)).filter((d) => d.status === 'missing' || d.status === 'returned');
  return open.length === 0 ? null : { count: open.length, due_on: open[0]!.due_on };
}

export async function sendDocument(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  requestId: string,
  fileIds: string[],
) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  return withKeyLock(sentKey(studentId, requestId), async () => {
    const [request, before] = await Promise.all([getRequest(kv, requestId), getSent(kv, studentId, requestId)]);
    if (!request?.student_ids.includes(studentId)) return fail('NOT_FOUND');
    if (!maySend(request, before)) return fail('CLOSED');
    const kept = before ? await filesOf(kv, before) : [];
    const files = await takeFiles(kv, userId, fileIds, kept);
    if (!files?.length) return fail('BAD_FILES');
    await store(kv, request, studentId, files, { before, byOffice: false });
    return { ok: true as const };
  });
}

/** While the office has not looked at it yet. */
export async function takeBackDocument(kv: KVNamespace, userId: string, studentId: string, requestId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  return withKeyLock(sentKey(studentId, requestId), async () => {
    const row = await getSent(kv, studentId, requestId);
    if (!row) return fail('NOT_FOUND');
    if (row.status !== 'sent') return fail('CLOSED');
    await deleteSent(kv, row);
    return { ok: true as const };
  });
}

async function store(
  kv: KVNamespace,
  request: DocumentRequest,
  studentId: string,
  files: FileRef[],
  { before, byOffice }: { before: Sent | null; byOffice: boolean },
): Promise<void> {
  const now = schoolNow().toISOString();
  const row: Sent = {
    request_id: request.id,
    student_id: studentId,
    status: byOffice ? 'accepted' : 'sent',
    files: files.map(({ id }) => ({ id })),
    sent_at: now,
    by_office: byOffice,
    checked_at: byOffice ? now : null,
    reason: null,
    // Counted from now on, and again from the day it is accepted: also a file nobody looks at goes.
    delete_on: request.keep_months === null ? null : addMonths(todayIst(), request.keep_months),
    left_delete_on: before?.left_delete_on ?? null,
  };
  await putSent(kv, row, before);
  // The files left out were deleted above, so only the new ones are claimed here.
  await claimFiles(kv, files.filter((f) => !before?.files.some((o) => o.id === f.id)), {
    kind: 'document',
    id: request.id,
    student_id: studentId,
  });
}

/** Whoever may see the child's documents now, and only while the file is one of them. */
export async function mayOpenDocument(
  kv: KVNamespace,
  who: { userId: string; isAdmin: boolean; activeMode: string | null },
  owner: { id: string; student_id: string },
  fileId: string,
): Promise<boolean> {
  const row = await getSent(kv, owner.student_id, owner.id);
  if (!row || !liveFiles(row).some((f) => f.id === fileId)) return false;
  if (who.activeMode === 'LinkedContact') return (await linkedContactStudentView(kv, who.userId, owner.student_id)).ok;
  return who.isAdmin;
}

// --- Office ---

async function audienceOf(kv: KVNamespace, audience: Audience): Promise<{ label: string; students: StudentRecord[] } | null> {
  if (audience.kind === 'student') {
    const student = await getStudent(kv, audience.student_id);
    return student?.status === 'active' ? { label: student.name, students: [student] } : null;
  }
  const all = (await listAllStudents(kv)).filter((s) => s.status === 'active');
  if (audience.kind === 'all') return { label: '', students: all };
  if (audience.kind === 'class') {
    const klass = await getClass(kv, audience.class_id);
    return klass && { label: klass.name, students: all.filter((s) => s.class_id === klass.id) };
  }
  const division = await getDivision(kv, audience.division_id);
  const klass = division && (await getClass(kv, division.class_id));
  return klass && { label: `${klass.name} · ${division.name}`, students: all.filter((s) => s.division_id === division.id) };
}

export async function askForDocument(
  kv: KVNamespace,
  adminUserId: string,
  input: Pick<DocumentRequest, 'type' | 'title' | 'note' | 'due_on' | 'keep_months'> & { audience: Audience },
): Promise<{ ok: true; request: DocumentRequest } | Fail<'NO_CHILDREN' | 'NO_AADHAAR' | 'BAD_DATE'>> {
  const { audience, ...details } = input;
  // The school has no legal need for a copy of it in this app.
  if (/a+dh?a+r|ആധാ/iu.test(`${details.title} ${details.note}`)) return fail('NO_AADHAAR');
  if (details.due_on && details.due_on < todayIst()) return fail('BAD_DATE');
  const found = await audienceOf(kv, audience);
  if (!found?.students.length) return fail('NO_CHILDREN');
  const scope = audience.kind === 'student' ? audience.student_id : GROUP;
  const request: DocumentRequest = {
    id: `${scope}.${newDatedId(todayIst())}`,
    ...details,
    title: details.type === 'other' ? details.title : '',
    audience: audience.kind,
    audience_label: found.label,
    student_ids: found.students.map((s) => s.id),
    created_by: adminUserId,
    created_at: schoolNow().toISOString(),
    closed_at: null,
  };
  await putRequest(kv, request);
  return { ok: true, request };
}

type StatusMeta = { status: SentStatus };

async function countsOf(kv: KVNamespace, id: string, total: number) {
  const counts = { sent: 0, accepted: 0, returned: 0 };
  for (const { meta } of await listKeys<StatusMeta>(kv, `docs:status:${id}:`)) if (meta) counts[meta.status] += 1;
  return { ...counts, missing: Math.max(0, total - counts.sent - counts.accepted - counts.returned) };
}

/** Newest first, a page at a time. */
export async function officeRequests(kv: KVNamespace, filter: { open: boolean; before?: string }) {
  const rows = (await listKeys<RequestMeta>(kv, REQUESTS))
    .flatMap(({ rest, meta }) => (meta && !meta.closed_at === filter.open ? [{ id: rest, ...meta }] : []))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .filter((r) => !filter.before || r.created_at < filter.before);
  const page = rows.slice(0, PAGE);
  return {
    data: await Promise.all(page.map(async (r) => ({ ...r, counts: await countsOf(kv, r.id, r.count) }))),
    next_before: rows.length > PAGE ? page.at(-1)!.created_at : null,
  };
}

/** One request with every child; the files are read only when a child is opened. */
export async function officeRequest(kv: KVNamespace, id: string) {
  const request = await getRequest(kv, id);
  if (!request) return null;
  const { student_ids, created_by, ...details } = request;
  void created_by;
  const [labels, statuses, students] = await Promise.all([
    studentLabels(kv, student_ids),
    listKeys<StatusMeta>(kv, `docs:status:${id}:`),
    Promise.all(student_ids.map((s) => getStudent(kv, s))),
  ]);
  const statusOf = new Map(statuses.map(({ rest, meta }) => [rest, meta?.status]));
  const children = students
    // A child who has left is not asked any more.
    .filter((s) => s !== null && (s.status === 'active' || statusOf.has(s.id)))
    .map((s) => ({ student_id: s!.id, ...labels.get(s!.id)!, status: statusOf.get(s!.id) ?? ('missing' as const) }))
    .sort((a, b) => a.class_label.localeCompare(b.class_label, 'en', { numeric: true }) || a.name.localeCompare(b.name));
  return { ...details, children };
}

/** Everything the office asked one child for. */
export async function officeChildDocuments(kv: KVNamespace, studentId: string) {
  return (await getStudent(kv, studentId)) ? documentsOf(kv, studentId) : null;
}

export async function closeRequest(kv: KVNamespace, id: string) {
  return withKeyLock(requestKey(id), async () => {
    const request = await getRequest(kv, id);
    if (!request) return fail('NOT_FOUND');
    if (request.closed_at) return fail('CLOSED');
    await putRequest(kv, { ...request, closed_at: schoolNow().toISOString() });
    return { ok: true as const };
  });
}

/** Children whose family still has to send something, for a reminder. */
export async function missingChildren(kv: KVNamespace, id: string): Promise<string[] | null> {
  const request = await getRequest(kv, id);
  if (!request || request.closed_at) return null;
  const done = (await listKeys<StatusMeta>(kv, `docs:status:${id}:`)).filter(({ meta }) => meta?.status !== 'returned');
  const skip = new Set(done.map(({ rest }) => rest));
  return request.student_ids.filter((s) => !skip.has(s));
}

/** F58 — children whose family still has to send something with its last day on one of these days. */
export async function documentsDueOn(kv: KVNamespace, days: string[]): Promise<string[]> {
  const open = (await listKeys<RequestMeta>(kv, REQUESTS)).filter(
    ({ meta }) => meta && !meta.closed_at && !!meta.due_on && days.includes(meta.due_on),
  );
  return (await Promise.all(open.map(({ rest }) => missingChildren(kv, rest)))).flatMap((ids) => ids ?? []);
}

/** One child has everything, so the request is finished. */
async function closeIfSingle(kv: KVNamespace, request: DocumentRequest): Promise<void> {
  if (request.audience === 'student' && !request.closed_at) await closeRequest(kv, request.id);
}

type Child = { requestId: string; studentId: string };

/** `sentAt` is what the office looked at: a file sent in the meantime must not be accepted unseen. */
async function changeSent(
  kv: KVNamespace,
  { requestId, studentId }: Child,
  sentAt: string,
  change: (row: Sent, request: DocumentRequest) => Partial<Sent> | null,
) {
  return withKeyLock(sentKey(studentId, requestId), async () => {
    const [request, row] = await Promise.all([getRequest(kv, requestId), getSent(kv, studentId, requestId)]);
    if (!request || !row) return fail('NOT_FOUND');
    if (row.sent_at !== sentAt) return fail('CHANGED');
    const next = change(row, request);
    if (!next) return fail('CLOSED');
    await putSent(kv, { ...row, ...next }, row);
    return { ok: true as const, request };
  });
}

export async function acceptDocument(kv: KVNamespace, child: Child, sentAt: string) {
  const result = await changeSent(kv, child, sentAt, (row, { keep_months }) =>
    row.status !== 'sent'
      ? null
      : {
          status: 'accepted',
          checked_at: schoolNow().toISOString(),
          delete_on: keep_months === null ? null : addMonths(todayIst(), keep_months),
        },
  );
  if (result.ok) await closeIfSingle(kv, result.request);
  return result;
}

/** The files go at once: the family has the paper and sends a better picture. */
export const returnDocument = (kv: KVNamespace, child: Child, sentAt: string, reason: string) =>
  changeSent(kv, child, sentAt, (row) =>
    row.status === 'returned' ? null : { status: 'returned', files: [], reason, checked_at: schoolNow().toISOString() },
  );

/** The office has seen it and does not need the copy any more. */
export const deleteDocumentFiles = (kv: KVNamespace, child: Child, sentAt: string) =>
  changeSent(kv, child, sentAt, (row) => (row.status === 'accepted' && row.files.length > 0 ? { files: [] } : null));

/** Handed in at the office: with a scan, or only noted. */
export async function receiveAtOffice(kv: KVNamespace, adminUserId: string, { requestId, studentId }: Child, fileIds: string[]) {
  const result = await withKeyLock(sentKey(studentId, requestId), async () => {
    const [request, before] = await Promise.all([getRequest(kv, requestId), getSent(kv, studentId, requestId)]);
    if (!request?.student_ids.includes(studentId)) return fail('NOT_FOUND');
    // What a family has sent is looked at first.
    if (before && before.status !== 'returned') return fail('CHANGED');
    const files = await takeFiles(kv, adminUserId, fileIds);
    if (!files) return fail('BAD_FILES');
    await store(kv, request, studentId, files, { before, byOffice: true });
    return { ok: true as const, request };
  });
  if (result.ok) await closeIfSingle(kv, result.request);
  return result;
}

// --- Leaving, erasing, storage period ---

async function allSentOf(kv: KVNamespace, studentId: string): Promise<Sent[]> {
  const rows = await Promise.all((await listKeys(kv, `${SENT}${studentId}:`)).map(({ rest }) => getSent(kv, studentId, rest)));
  return rows.filter((r) => r !== null);
}

/** A child who leaves: the files go after 90 days. `left` is false when the move is undone. */
export async function setDocumentsOfLeaver(kv: KVNamespace, studentId: string, left: boolean): Promise<void> {
  for (const row of await allSentOf(kv, studentId)) {
    await putSent(kv, { ...row, left_delete_on: left ? addDays(todayIst(), DAYS_AFTER_LEAVING) : null }, row);
  }
}

/** F31. */
export async function eraseStudentDocuments(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  let deleted = 0;
  if (!budget.take(2)) return { deleted, complete: false };
  for (const { rest } of await listKeys(kv, `${SENT}${studentId}:`)) {
    if (!budget.take(9)) return { deleted, complete: false };
    const row = await getSent(kv, studentId, rest);
    if (row) await deleteSent(kv, row);
    deleted += 1;
  }
  for (const { rest } of await listKeys(kv, `${REQUESTS}${studentId}.`)) {
    if (!budget.take(1)) return { deleted, complete: false };
    await kv.delete(requestKey(`${studentId}.${rest}`));
  }
  return { deleted, complete: true };
}

/** Requests closed before the cutoff, once none of their files is kept any more. */
export async function purgeDocumentRequests(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  let deleted = 0;
  if (!budget.take(1)) return { deleted, complete: false };
  for (const { rest: id, meta } of await listKeys<RequestMeta>(kv, REQUESTS)) {
    if (!meta?.closed_at || meta.closed_at >= cutoff) continue;
    if (!budget.take(2)) return { deleted, complete: false };
    let kept = false;
    for (const { rest: studentId } of await listKeys(kv, `docs:status:${id}:`)) {
      if (!budget.take(9)) return { deleted, complete: false };
      const row = await getSent(kv, studentId, id);
      if (row && liveFiles(row).length > 0) kept = true;
      else if (row) await deleteSent(kv, row);
      else await kv.delete(statusKey(id, studentId));
    }
    if (kept) continue;
    await kv.delete(requestKey(id));
    deleted += 1;
  }
  return { deleted, complete: true };
}
