/**
 * F31 — erases a child's records after the office accepts an erasure request. It waits a week, in
 * which the office can stop it and the parent can cancel, then runs with the nightly job.
 *
 * Kept, because the school has to be able to show them: the register entry (name, admission number,
 * class, admission date), attendance, marks, grades beyond exams, report cards, issued certificates, fees, consent history, the data requests themselves,
 * serious safety cases and the record of chats opened by the principal (F46, until their own period ends),
 * and the names of the guardians.
 */
import type { Env } from '../../env';
import { logJson } from '../../middleware/logger';
import {
  countStudentAnnouncements,
  eraseStudentAnnouncements,
} from '../announcements/admin-announce-store';
import { eraseStudentFromGroups } from '../announcements/custom-group-store';
import { eraseStudentNotifications } from '../attendance/attendance-store';
import { appendAuditEvent } from '../auth/audit-store';
import { eraseStudentReplies } from '../calendar/event-replies';
import { eraseStudentRides } from '../bus/boarding-store';
import { countStudentBusRecords, eraseStudentBus } from '../bus/bus-store';
import { eraseStudentCertificates } from '../certificates/certificate-store';
import { eraseStudentHealth } from '../child-health/views';
import { countStudentMessages, eraseStudentChats } from '../chat/chat-store';
import { endAllConsents } from '../consent/consent-store';
import { eraseStudentDocuments } from '../documents/document-store';
import { listStudentDues, remainingPaise } from '../fees/fees-store';
import { eraseStudentAiNotes } from '../ai/teacher-store';
import { eraseStudentHomework } from '../homework/homework-store';
import { eraseStudentInbox } from '../inbox/alert-log';
import { countStudentLeave, eraseStudentLeave } from '../leave/leave-store';
import { eraseStudentMeetings } from '../meetings/meetings-store';
import { eraseStudentPickups } from '../pickup/pickup-store';
import { eraseStudentInsights } from '../parent/student-insights-store';
import { dropFromIndex, OpBudget, type ErasedPart } from '../retention/expire';
import {
  closeStudentAccess,
  eraseGuardian,
  getStudent,
  guardianErasures,
  listAllStudents,
} from '../roster/roster-store';
import { countStudentCases, eraseStudentCases } from '../safety/case-store';
import { eraseStudentServices, listStudentServiceMemberships } from '../services/services-store';
import { getDataRequest, ownLink, saveDataRequest, type DataRequest } from './data-request-store';

/** Deleting cannot be undone, so there is a week to correct a mistake (as in F29). */
export const ERASURE_WAIT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Requests with a planned erasure, so the nightly job need not read every request. */
const PENDING_KEY = 'erasure:request-ids';
/** Leaves room below the KV limit of about 1,000 operations per run. */
const OPS_PER_RUN = 800;
/** The guardian step reads every child's guardians; in a large school it takes a run of its own. */
const GUARDIAN_STEP_MAX = 700;

const waitEnds = (from: Date) => new Date(from.getTime() + ERASURE_WAIT_DAYS * DAY_MS).toISOString();

type Failure = 'NOT_FOUND' | 'NOT_ERASURE' | 'NOT_OPEN' | 'NOT_PRIMARY_GUARDIAN' | 'NOT_SCHEDULED';
type Result<T> = ({ ok: true } & T) | { ok: false; code: Failure };

/** An open erasure request that still comes from the child's primary guardian. */
async function openErasure(kv: KVNamespace, id: string): Promise<Result<{ request: DataRequest }>> {
  const request = await getDataRequest(kv, id);
  if (!request) return { ok: false, code: 'NOT_FOUND' };
  if (request.type !== 'erasure') return { ok: false, code: 'NOT_ERASURE' };
  if (request.status !== 'open' || request.erasure) return { ok: false, code: 'NOT_OPEN' };
  const link = await ownLink(kv, request.linked_contact_id, request.student_id);
  return link?.is_primary_guardian ? { ok: true, request } : { ok: false, code: 'NOT_PRIMARY_GUARDIAN' };
}

/** What would be deleted, and what the office should know before it decides. */
export async function erasurePreview(kv: KVNamespace, id: string) {
  const open = await openErasure(kv, id);
  if (!open.ok) return open;
  const studentId = open.request.student_id;
  const [messages, leave, bus, services, announcements, cases, guardians, dues] = await Promise.all([
    countStudentMessages(kv, studentId),
    countStudentLeave(kv, studentId),
    countStudentBusRecords(kv, studentId),
    listStudentServiceMemberships(kv, studentId),
    countStudentAnnouncements(kv, studentId),
    countStudentCases(kv, studentId),
    guardianErasures(kv, studentId),
    listStudentDues(kv, studentId),
  ]);
  return {
    ok: true as const,
    preview: {
      erase_on: waitEnds(new Date()),
      deletes: {
        messages,
        leave,
        bus,
        services: services.enrolled.length + services.waitlisted.length,
        announcements,
        cases,
      },
      guardians: guardians.map((g) => ({ name: g.contact.display_name, outcome: g.outcome })),
      outstanding_paise: dues
        .filter((d) => d.status !== 'cancelled')
        .reduce((sum, d) => sum + remainingPaise(d), 0),
    },
  };
}

export async function scheduleErasure(
  kv: KVNamespace,
  adminUserId: string,
  id: string,
  reply: string,
): Promise<Result<{ request: DataRequest }>> {
  const open = await openErasure(kv, id);
  if (!open.ok) return open;
  const now = new Date();
  const request: DataRequest = {
    ...open.request,
    erasure: {
      scheduled_by: adminUserId,
      scheduled_at: now.toISOString(),
      erase_on: waitEnds(now),
      reply,
      started_at: null,
      deleted: {},
    },
  };
  const pending = await pendingIds(kv);
  await kv.put(PENDING_KEY, JSON.stringify([...pending.filter((other) => other !== id), id]));
  await saveDataRequest(kv, request);
  return { ok: true, request };
}

/** The request is open again, waiting for an answer. */
export async function stopErasure(kv: KVNamespace, id: string): Promise<Result<{ request: DataRequest }>> {
  const request = await getDataRequest(kv, id);
  if (!request) return { ok: false, code: 'NOT_FOUND' };
  if (request.status !== 'open' || !request.erasure || request.erasure.started_at) {
    return { ok: false, code: 'NOT_SCHEDULED' };
  }
  const next: DataRequest = { ...request, erasure: null };
  await saveDataRequest(kv, next);
  await dropFromIndex(kv, PENDING_KEY, [id]);
  return { ok: true, request: next };
}

async function pendingIds(kv: KVNamespace): Promise<string[]> {
  const raw = await kv.get(PENDING_KEY);
  return raw ? (JSON.parse(raw) as string[]) : [];
}

type Step = [name: string, run: (kv: KVNamespace, studentId: string, budget: OpBudget) => Promise<ErasedPart>];

/** Each step can stop half-way and be run again. Guardians go last: the steps before may need them. */
const STEPS: Step[] = [
  ['leave', eraseStudentLeave],
  ['bus', eraseStudentBus],
  ['bus_rides', eraseStudentRides],
  ['services', eraseStudentServices],
  ['announcements', eraseStudentAnnouncements],
  ['groups', eraseStudentFromGroups],
  ['notifications', eraseStudentNotifications],
  ['alerts', eraseStudentInbox],
  ['homework', eraseStudentHomework],
  ['ai_notes', eraseStudentAiNotes],
  ['meetings', eraseStudentMeetings],
  ['pickups', eraseStudentPickups],
  ['event_replies', eraseStudentReplies],
  ['health', eraseStudentHealth],
  ['certificates', eraseStudentCertificates],
  ['documents', eraseStudentDocuments],
  ['cases', eraseStudentCases],
  ['messages', eraseStudentChats],
  ['guardians', eraseGuardians],
];

async function eraseGuardians(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  const cost = (await listAllStudents(kv)).length * 3 + 40;
  if (!budget.take(Math.min(cost, GUARDIAN_STEP_MAX))) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const guardian of await guardianErasures(kv, studentId)) {
    if (guardian.contact.status === 'inactive' && !guardian.contact.email) continue; // done in an earlier run
    await eraseGuardian(kv, guardian);
    if (guardian.outcome !== 'kept') deleted += 1;
  }
  return { deleted, complete: true };
}

/** Runs one erasure as far as the budget allows. True when it is finished. */
async function eraseChild(kv: KVNamespace, request: DataRequest, budget: OpBudget): Promise<boolean> {
  const erasure = { ...request.erasure!, deleted: { ...request.erasure!.deleted } };
  const studentId = request.student_id;
  if (!erasure.started_at) {
    if (!budget.take(40)) return false;
    erasure.started_at = new Date().toISOString();
    await saveDataRequest(kv, { ...request, erasure });
  }
  // Repeated on every run, in case an earlier one stopped half-way.
  if (!budget.take(30)) return false;
  await closeStudentAccess(kv, studentId);
  await endAllConsents(kv, studentId, 'guardian');
  await eraseStudentInsights(kv, studentId);

  let finished = true;
  for (const [name, run] of STEPS) {
    const { deleted, complete } = await run(kv, studentId, budget);
    if (deleted > 0) erasure.deleted[name] = (erasure.deleted[name] ?? 0) + deleted;
    if (!complete) {
      finished = false;
      break;
    }
  }

  await saveDataRequest(kv, {
    ...request,
    erasure,
    ...(finished
      ? {
          status: 'done' as const,
          closed_at: new Date().toISOString(),
          closed_by_user_id: erasure.scheduled_by,
          reply: erasure.reply,
        }
      : {}),
  });
  if (!finished) return false;
  await dropFromIndex(kv, PENDING_KEY, [request.id]);
  await appendAuditEvent(kv, {
    actorUserId: 'system',
    action: 'data_request.erased',
    meta: {
      request_id: request.id,
      student_id: studentId,
      ...Object.fromEntries(Object.entries(erasure.deleted).map(([k, n]) => [k, String(n)])),
    },
  });
  return true;
}

/** Started by the nightly job. Returns the operations left for the retention clean-up. */
export async function runDueErasures(env: Env, now = new Date(), ops = OPS_PER_RUN): Promise<number> {
  const kv = env.KV;
  const budget = new OpBudget(ops);
  budget.take(1);
  for (const id of await pendingIds(kv)) {
    if (!budget.take(10)) break;
    try {
      const request = await getDataRequest(kv, id);
      if (request?.status !== 'open' || !request.erasure) {
        await dropFromIndex(kv, PENDING_KEY, [id]);
        continue;
      }
      if (request.erasure.erase_on > now.toISOString()) continue;
      if (!request.erasure.started_at) {
        const [link, student] = await Promise.all([
          ownLink(kv, request.linked_contact_id, request.student_id),
          getStudent(kv, request.student_id),
        ]);
        if (!student || !link?.is_primary_guardian) {
          // The guardian changed during the wait: the office has to look at it again.
          await stopErasure(kv, id);
          logJson('INFO', 'erasure stopped: guardian changed', { request_id: id });
          continue;
        }
      }
      const finished = await eraseChild(kv, request, budget);
      logJson('INFO', 'erasure run', { request_id: id, finished });
      if (!finished) break;
    } catch (err) {
      // One failing request must not stop the others or the clean-up; it is tried again next run.
      logJson('ERROR', 'erasure failed', { request_id: id, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return budget.remaining;
}
