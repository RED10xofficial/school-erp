/**
 * F30 — what a guardian asks the school to do about their data: correct it, erase it, or answer a
 * complaint. Requests do not depend on the selected child, because a child whose access is frozen
 * (consent withdrawn) can no longer be selected, and that family must still be able to ask.
 */
import {
  findLinkedContactByUserId,
  getClass,
  getDivision,
  getLinkedContact,
  getStudent,
  linkedContactStudentView,
  linksForStudent,
  contactStudentIds,
  type LinkedContactRecord,
} from '../roster/roster-store';
import { retentionView } from '../retention/retention-store';
import { openingsOfStudent } from '../safety/chat-access-store';

export const REQUEST_TYPES = ['correction', 'erasure', 'complaint'] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];
export type RequestOutcome = 'done' | 'refused';
export type RequestStatus = 'open' | 'cancelled' | RequestOutcome;

export type DataRequest = {
  id: string;
  type: RequestType;
  student_id: string;
  linked_contact_id: string;
  details: string;
  status: RequestStatus;
  created_at: string;
  /** The school's own target for an answer. */
  due_at: string;
  closed_at: string | null;
  closed_by_user_id: string | null;
  reply: string | null;
  /** F31 — set while the office's erasure waits or runs, and kept afterwards as proof. */
  erasure?: Erasure | null;
};

/** `reply` is shown to the parent during the wait, because the login may go with the records. */
export type Erasure = {
  scheduled_by: string;
  scheduled_at: string;
  erase_on: string;
  reply: string;
  /** Set when deletion begins; from then on it cannot be stopped. */
  started_at: string | null;
  deleted: Record<string, number>;
};

const REPLY_DAYS = 30;
const MAX_OPEN_PER_GUARDIAN = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const itemKey = (id: string) => `datareq:item:${id}`;
const contactKey = (contactId: string) => `datareq:contact:${contactId}:ids`;
const ALL_KEY = 'datareq:ids';

/** The erasure to show: none once the request is closed. */
const waiting = (row: DataRequest) => (row.status === 'open' ? (row.erasure ?? null) : null);

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

async function prependId(kv: KVNamespace, key: string, id: string): Promise<void> {
  await putJson(kv, key, [id, ...((await getJson<string[]>(kv, key)) ?? [])]);
}

async function loadRequests(kv: KVNamespace, listKey: string): Promise<DataRequest[]> {
  const ids = (await getJson<string[]>(kv, listKey)) ?? [];
  const rows = await Promise.all(ids.map((id) => getJson<DataRequest>(kv, itemKey(id))));
  return rows.filter((row): row is DataRequest => row != null);
}

/** The guardian's link to a child, frozen included; never a revoked or custody-restricted one. */
export async function ownLink(kv: KVNamespace, contactId: string, studentId: string) {
  const links = await linksForStudent(kv, studentId);
  return links.find((l) => l.linked_contact_id === contactId && l.status !== 'revoked' && !l.is_restricted) ?? null;
}

/** Every child a guardian may still ask about, children who left included. */
export async function childrenOfContact(kv: KVNamespace, contactId: string) {
  const ids = await contactStudentIds(kv, contactId);
  const [students, links] = await Promise.all([
    Promise.all(ids.map((id) => getStudent(kv, id))),
    Promise.all(ids.map((id) => ownLink(kv, contactId, id))),
  ]);
  return students.flatMap((student, i) => (student && links[i] ? [{ student, link: links[i] }] : []));
}

async function toParentRow(kv: KVNamespace, row: DataRequest) {
  return {
    id: row.id,
    type: row.type,
    student_name: (await getStudent(kv, row.student_id))?.name ?? '',
    details: row.details,
    status: row.status,
    created_at: row.created_at,
    due_at: row.due_at,
    closed_at: row.closed_at,
    reply: row.reply ?? waiting(row)?.reply ?? null,
    /** The day the records are erased, while the family can still cancel. */
    erase_on: waiting(row)?.erase_on ?? null,
    erasing: waiting(row)?.started_at != null,
    replied_at: row.closed_at ?? waiting(row)?.scheduled_at ?? null,
  };
}

/** The guardian's own requests, and the children they may ask about. */
export async function parentRequestsView(kv: KVNamespace, userId: string) {
  const contact = await findLinkedContactByUserId(kv, userId);
  if (!contact) return { children: [], data: [] };
  const [own, requests] = await Promise.all([childrenOfContact(kv, contact.id), loadRequests(kv, contactKey(contact.id))]);
  return {
    children: own.map(({ student, link }) => ({
      student_id: student.id,
      name: student.name,
      can_erase: link.is_primary_guardian,
    })),
    data: await Promise.all(requests.map((row) => toParentRow(kv, row))),
  };
}

type CreateFailure = 'NOT_LINKED' | 'NOT_PRIMARY_GUARDIAN' | 'ALREADY_OPEN' | 'TOO_MANY_OPEN';

export async function createDataRequest(
  kv: KVNamespace,
  userId: string,
  input: { student_id: string; type: RequestType; details: string },
): Promise<{ ok: true; request: DataRequest } | { ok: false; code: CreateFailure }> {
  const contact = await findLinkedContactByUserId(kv, userId);
  const link = contact ? await ownLink(kv, contact.id, input.student_id) : null;
  if (!contact || !link) return { ok: false, code: 'NOT_LINKED' };
  // Erasing affects the whole family, so it is asked by the guardian who gives the consents.
  if (input.type === 'erasure' && !link.is_primary_guardian) return { ok: false, code: 'NOT_PRIMARY_GUARDIAN' };

  const open = (await loadRequests(kv, contactKey(contact.id))).filter((r) => r.status === 'open');
  if (input.type === 'erasure' && open.some((r) => r.type === 'erasure' && r.student_id === input.student_id)) {
    return { ok: false, code: 'ALREADY_OPEN' };
  }
  if (open.length >= MAX_OPEN_PER_GUARDIAN) return { ok: false, code: 'TOO_MANY_OPEN' };

  const now = new Date();
  const request: DataRequest = {
    id: `dreq_${crypto.randomUUID().slice(0, 12)}`,
    ...input,
    linked_contact_id: contact.id,
    status: 'open',
    created_at: now.toISOString(),
    due_at: new Date(now.getTime() + REPLY_DAYS * DAY_MS).toISOString(),
    closed_at: null,
    closed_by_user_id: null,
    reply: null,
  };
  await putJson(kv, itemKey(request.id), request);
  await prependId(kv, contactKey(contact.id), request.id);
  await prependId(kv, ALL_KEY, request.id);
  return { ok: true, request };
}

type CloseResult = { ok: true; request: DataRequest } | { ok: false; code: 'NOT_FOUND' | 'NOT_OPEN' };

async function closeRequest(
  kv: KVNamespace,
  request: DataRequest | null,
  close: { status: 'cancelled' | RequestOutcome; userId: string; reply: string | null },
): Promise<CloseResult> {
  if (!request) return { ok: false, code: 'NOT_FOUND' };
  if (request.status !== 'open' || request.erasure?.started_at) return { ok: false, code: 'NOT_OPEN' };
  // The office stops a planned erasure first; the parent may simply cancel.
  if (request.erasure && close.status !== 'cancelled') return { ok: false, code: 'NOT_OPEN' };
  const next: DataRequest = {
    ...request,
    status: close.status,
    closed_at: new Date().toISOString(),
    closed_by_user_id: close.userId,
    reply: close.reply,
    erasure: null,
  };
  await putJson(kv, itemKey(request.id), next);
  return { ok: true, request: next };
}

export const getDataRequest = (kv: KVNamespace, id: string) => getJson<DataRequest>(kv, itemKey(id));

export const saveDataRequest = (kv: KVNamespace, request: DataRequest) => putJson(kv, itemKey(request.id), request);

export async function cancelDataRequest(kv: KVNamespace, userId: string, id: string): Promise<CloseResult> {
  const [contact, request] = await Promise.all([
    findLinkedContactByUserId(kv, userId),
    getJson<DataRequest>(kv, itemKey(id)),
  ]);
  const own = contact != null && request?.linked_contact_id === contact.id;
  return closeRequest(kv, own ? request : null, { status: 'cancelled', userId, reply: null });
}

/** Records the school's answer. It changes no other data: the office does the work itself. */
export async function answerDataRequest(
  kv: KVNamespace,
  adminUserId: string,
  id: string,
  outcome: RequestOutcome,
  reply: string,
): Promise<CloseResult> {
  const request = await getJson<DataRequest>(kv, itemKey(id));
  return closeRequest(kv, request, { status: outcome, userId: adminUserId, reply });
}

/** Every request, open ones first by due date, then closed ones newest first. */
export async function adminRequestsView(kv: KVNamespace) {
  const rows = await Promise.all(
    (await loadRequests(kv, ALL_KEY)).map(async (row) => {
      const [student, guardian] = await Promise.all([
        getStudent(kv, row.student_id),
        getLinkedContact(kv, row.linked_contact_id),
      ]);
      const [klass, division] = student
        ? await Promise.all([getClass(kv, student.class_id), getDivision(kv, student.division_id)])
        : [null, null];
      return {
        id: row.id,
        type: row.type,
        student_id: row.student_id,
        student_name: student?.name ?? '',
        class_name: klass?.name ?? '',
        division_name: division?.name ?? '',
        guardian: guardian && { name: guardian.display_name, phone: guardian.phone, email: guardian.email },
        details: row.details,
        status: row.status,
        created_at: row.created_at,
        due_at: row.due_at,
        closed_at: row.closed_at,
        reply: row.reply ?? waiting(row)?.reply ?? null,
        erase_on: waiting(row)?.erase_on ?? null,
        erasing: waiting(row)?.started_at != null,
        erased: row.status === 'done' && row.erasure != null,
        replied_at: row.closed_at ?? waiting(row)?.scheduled_at ?? null,
      };
    }),
  );
  return rows.sort((a, b) => {
    if (a.status === 'open' && b.status === 'open') return a.due_at.localeCompare(b.due_at);
    if (a.status === 'open' || b.status === 'open') return a.status === 'open' ? -1 : 1;
    return (b.closed_at ?? '').localeCompare(a.closed_at ?? '');
  });
}

const contactDetails = (c: LinkedContactRecord) => ({ name: c.display_name, email: c.email, phone: c.phone });

/**
 * "My data": the details held about the child and about the guardian who asks. Other guardians'
 * details are theirs, so they are not shown. Attendance, marks and messages have their own screens.
 */
export async function myDataView(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const [student, contact, retention, openings] = await Promise.all([
    getStudent(kv, studentId),
    findLinkedContactByUserId(kv, userId),
    retentionView(kv),
    openingsOfStudent(kv, studentId),
  ]);
  if (!student || !contact) return { ok: false as const, code: 'NOT_FOUND' as const };
  return {
    ok: true as const,
    data: {
      child: {
        name: student.name,
        admission_no: student.admission_no,
        class_name: access.view.class_name,
        division_name: access.view.division_name,
        admitted_on: student.admitted_on ?? null,
      },
      guardian: contactDetails(contact),
      /** F46 — when the principal read a chat about this child, and why. */
      chat_openings: openings,
      /** Months, or null when the school has set no period. */
      kept_months: Object.fromEntries(
        retention.types.filter((r) => r.type !== 'audit').map((r) => [r.type, r.months]),
      ),
    },
  };
}
