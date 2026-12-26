import { ensureServiceDue, validAmount } from '../fees/fees-store';
import { dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import { linkedContactStudentView, getStudent } from '../roster/roster-store';
import {
  normalizeServiceAudience,
  studentEligibleForService,
  validateServiceAudience,
  type ServiceAudience,
} from './services-audience';

export type ServiceStatus = 'open' | 'closed';

export type ServiceOffer = {
  id: string;
  title: string;
  description: string | null;
  capacity: number;
  status: ServiceStatus;
  audience: ServiceAudience;
  class_ids: string[];
  /** F14 — fee per enrolled student in paise; null = free. */
  fee_amount_paise?: number | null;
  created_at: string;
  updated_at: string | null;
};

export type ServiceEnrolment = {
  id: string;
  service_id: string;
  student_id: string;
  enrolled_at: string;
  enrolled_by_user_id: string;
};

export type ServiceWaitlistEntry = {
  id: string;
  service_id: string;
  student_id: string;
  position: number;
  joined_at: string;
  joined_by_user_id: string;
};

const P = {
  offer: (id: string) => `services:offer:${id}`,
  allIds: 'services:all-ids',
  enrolled: (serviceId: string) => `services:service:${serviceId}:enrolled-student-ids`,
  waitlist: (serviceId: string) => `services:service:${serviceId}:waitlist-student-ids`,
  enrolKey: (serviceId: string, studentId: string) => `services:enrol:${serviceId}:${studentId}`,
  waitKey: (serviceId: string, studentId: string) => `services:wait:${serviceId}:${studentId}`,
};

const TITLE_MAX = 200;
const DESC_MAX = 2000;

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

function newServiceId(): string {
  return `svc_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function newEnrolmentId(): string {
  return `svce_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function newWaitId(): string {
  return `svcw_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

async function getOffer(kv: KVNamespace, id: string): Promise<ServiceOffer | null> {
  const raw = await getJson<ServiceOffer>(kv, P.offer(id));
  if (!raw) return null;
  const audience = normalizeServiceAudience(raw);
  return { ...raw, ...audience };
}

async function listEnrolledStudentIds(kv: KVNamespace, serviceId: string): Promise<string[]> {
  return (await getJson<string[]>(kv, P.enrolled(serviceId))) ?? [];
}

async function listWaitlistStudentIds(kv: KVNamespace, serviceId: string): Promise<string[]> {
  return (await getJson<string[]>(kv, P.waitlist(serviceId))) ?? [];
}

export function serviceSummary(offer: ServiceOffer, counts?: { enrolled: number; waitlist: number }) {
  const enrolled = counts?.enrolled ?? 0;
  const waitlist = counts?.waitlist ?? 0;
  return {
    id: offer.id,
    title: offer.title,
    description: offer.description,
    capacity: offer.capacity,
    status: offer.status,
    audience: offer.audience,
    class_ids: offer.class_ids,
    fee_amount_paise: offer.fee_amount_paise ?? null,
    enrolled_count: enrolled,
    waitlist_count: waitlist,
    created_at: offer.created_at,
    updated_at: offer.updated_at,
  };
}

/** F14 AC 10 — a paid service raises one fee due when a student gets a seat. */
async function raiseServiceDue(kv: KVNamespace, offer: ServiceOffer, studentId: string, userId: string) {
  if (!offer.fee_amount_paise) return;
  await ensureServiceDue(kv, {
    student_id: studentId,
    service_id: offer.id,
    title: offer.title,
    fee_amount_paise: offer.fee_amount_paise,
    created_by_user_id: userId,
  });
}

export async function createServiceOffer(
  kv: KVNamespace,
  input: {
    title: string;
    description?: string | null;
    capacity: number;
    status?: ServiceStatus;
    audience?: ServiceAudience;
    class_ids?: string[];
    fee_amount_paise?: number | null;
  },
):
  Promise<{ ok: true; offer: ServiceOffer } | { ok: false; code: 'UNPROCESSABLE'; message: string }> {
  const title = input.title.trim();
  if (!title || title.length > TITLE_MAX) {
    return { ok: false, code: 'UNPROCESSABLE', message: 'Invalid title' };
  }
  if (!Number.isInteger(input.capacity) || input.capacity < 1) {
    return { ok: false, code: 'UNPROCESSABLE', message: 'Capacity must be at least 1' };
  }
  if (input.fee_amount_paise != null && !validAmount(input.fee_amount_paise)) {
    return { ok: false, code: 'UNPROCESSABLE', message: 'Fee must be a positive whole number of paise' };
  }
  const audienceResult = await validateServiceAudience(kv, input.audience, input.class_ids);
  if (!audienceResult.ok) {
    return { ok: false, code: 'UNPROCESSABLE', message: audienceResult.message };
  }
  const description =
    input.description == null || input.description === ''
      ? null
      : String(input.description).slice(0, DESC_MAX);

  const offer: ServiceOffer = {
    id: newServiceId(),
    title,
    description,
    capacity: input.capacity,
    status: input.status ?? 'open',
    audience: audienceResult.audience,
    class_ids: audienceResult.class_ids,
    fee_amount_paise: input.fee_amount_paise ?? null,
    created_at: new Date().toISOString(),
    updated_at: null,
  };
  await putJson(kv, P.offer(offer.id), offer);
  const ids = (await getJson<string[]>(kv, P.allIds)) ?? [];
  ids.unshift(offer.id);
  await putJson(kv, P.allIds, ids);
  return { ok: true, offer };
}

export async function updateServiceOffer(
  kv: KVNamespace,
  serviceId: string,
  patch: Partial<
    Pick<
      ServiceOffer,
      'title' | 'description' | 'capacity' | 'status' | 'audience' | 'class_ids' | 'fee_amount_paise'
    >
  >,
):
  Promise<
    | { ok: true; offer: ServiceOffer }
    | { ok: false; code: 'NOT_FOUND' | 'UNPROCESSABLE'; message?: string }
  > {
  const offer = await getOffer(kv, serviceId);
  if (!offer) return { ok: false, code: 'NOT_FOUND' };

  if (patch.title != null) {
    const title = patch.title.trim();
    if (!title || title.length > TITLE_MAX) {
      return { ok: false, code: 'UNPROCESSABLE', message: 'Invalid title' };
    }
    offer.title = title;
  }
  if (patch.description !== undefined) {
    offer.description =
      patch.description == null || patch.description === ''
        ? null
        : String(patch.description).slice(0, DESC_MAX);
  }
  if (patch.capacity != null) {
    if (!Number.isInteger(patch.capacity) || patch.capacity < 1) {
      return { ok: false, code: 'UNPROCESSABLE', message: 'Invalid capacity' };
    }
    const enrolled = (await listEnrolledStudentIds(kv, serviceId)).length;
    if (patch.capacity < enrolled) {
      return { ok: false, code: 'UNPROCESSABLE', message: 'Capacity below enrolled count' };
    }
    offer.capacity = patch.capacity;
  }
  if (patch.status != null) {
    offer.status = patch.status;
  }
  if (patch.fee_amount_paise !== undefined) {
    // Changes apply to future enrolments; dues already raised keep their amount.
    if (patch.fee_amount_paise !== null && !validAmount(patch.fee_amount_paise)) {
      return { ok: false, code: 'UNPROCESSABLE', message: 'Fee must be a positive whole number of paise' };
    }
    offer.fee_amount_paise = patch.fee_amount_paise;
  }
  if (patch.audience != null || patch.class_ids != null) {
    const audienceResult = await validateServiceAudience(
      kv,
      patch.audience ?? offer.audience,
      patch.class_ids ?? offer.class_ids,
    );
    if (!audienceResult.ok) {
      return { ok: false, code: 'UNPROCESSABLE', message: audienceResult.message };
    }
    offer.audience = audienceResult.audience;
    offer.class_ids = audienceResult.class_ids;
  }
  offer.updated_at = new Date().toISOString();
  await putJson(kv, P.offer(serviceId), offer);
  return { ok: true, offer };
}

export async function listAdminServices(kv: KVNamespace) {
  const ids = (await getJson<string[]>(kv, P.allIds)) ?? [];
  const data = [];
  await Promise.all(ids.flatMap((id) => [getOffer(kv, id), listEnrolledStudentIds(kv, id), listWaitlistStudentIds(kv, id)]));
  for (const id of ids) {
    const offer = await getOffer(kv, id);
    if (!offer) continue;
    const enrolled = (await listEnrolledStudentIds(kv, id)).length;
    const waitlist = (await listWaitlistStudentIds(kv, id)).length;
    data.push(serviceSummary(offer, { enrolled, waitlist }));
  }
  return { data };
}

export async function listLinkedContactServices(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null,
):
  Promise<
    | {
        ok: true;
        data: Array<
          ReturnType<typeof serviceSummary> & {
            seats_remaining: number;
            child_state: 'none' | 'enrolled' | 'waitlisted';
            waitlist_position: number | null;
          }
        >;
      }
    | { ok: false; code: 'NOT_SET' | 'FROZEN' | 'NOT_FOUND' | 'NOT_LINKED' }
  > {
  if (!activeStudentId) return { ok: false, code: 'NOT_SET' };
  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) return { ok: false, code: view.code === 'FROZEN' ? 'FROZEN' : view.code };

  const student = await getStudent(kv, activeStudentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  const ids = (await getJson<string[]>(kv, P.allIds)) ?? [];
  const data = [];
  await Promise.all(ids.flatMap((id) => [getOffer(kv, id), listEnrolledStudentIds(kv, id), listWaitlistStudentIds(kv, id)]));
  for (const id of ids) {
    const offer = await getOffer(kv, id);
    if (!offer || offer.status !== 'open') continue;
    const enrolledIds = await listEnrolledStudentIds(kv, id);
    const waitIds = await listWaitlistStudentIds(kv, id);
    const isMember = enrolledIds.includes(activeStudentId) || waitIds.includes(activeStudentId);
    if (!isMember && !studentEligibleForService(offer, student.class_id)) continue;
    const enrolled = enrolledIds.length;
    const waitlist = waitIds.length;
    let child_state: 'none' | 'enrolled' | 'waitlisted' = 'none';
    let waitlist_position: number | null = null;
    if (enrolledIds.includes(activeStudentId)) child_state = 'enrolled';
    else if (waitIds.includes(activeStudentId)) {
      child_state = 'waitlisted';
      waitlist_position = waitIds.indexOf(activeStudentId) + 1;
    }
    data.push({
      ...serviceSummary(offer, { enrolled, waitlist }),
      seats_remaining: Math.max(0, offer.capacity - enrolled),
      child_state,
      waitlist_position,
    });
  }
  return { ok: true, data };
}

export async function optInService(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null,
  serviceId: string,
):
  Promise<
    | {
        ok: true;
        service_id: string;
        student_id: string;
        outcome: 'enrolled' | 'waitlisted';
        waitlist_position: number | null;
      }
    | {
        ok: false;
        code: 'NOT_SET' | 'NOT_FOUND' | 'FROZEN' | 'NOT_LINKED' | 'FORBIDDEN' | 'CONFLICT';
        message?: string;
      }
  > {
  if (!activeStudentId) return { ok: false, code: 'NOT_SET' };
  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) {
    if (view.code === 'FROZEN') return { ok: false, code: 'FROZEN' };
    if (view.code === 'NOT_FOUND') return { ok: false, code: 'NOT_FOUND' };
    return { ok: false, code: 'NOT_LINKED' };
  }

  const offer = await getOffer(kv, serviceId);
  if (!offer) return { ok: false, code: 'NOT_FOUND' };
  if (offer.status !== 'open') return { ok: false, code: 'FORBIDDEN', message: 'Service closed' };

  const student = await getStudent(kv, activeStudentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };
  if (!studentEligibleForService(offer, student.class_id)) {
    return { ok: false, code: 'FORBIDDEN', message: 'Not eligible for this service' };
  }

  const existingEnrol = await getJson<ServiceEnrolment>(kv, P.enrolKey(serviceId, activeStudentId));
  if (existingEnrol) {
    return { ok: false, code: 'CONFLICT', message: 'Already enrolled' };
  }
  const existingWait = await getJson<ServiceWaitlistEntry>(kv, P.waitKey(serviceId, activeStudentId));
  if (existingWait) {
    return { ok: false, code: 'CONFLICT', message: 'Already waitlisted' };
  }

  const enrolledIds = await listEnrolledStudentIds(kv, serviceId);
  if (enrolledIds.length < offer.capacity) {
    const enrolment: ServiceEnrolment = {
      id: newEnrolmentId(),
      service_id: serviceId,
      student_id: activeStudentId,
      enrolled_at: new Date().toISOString(),
      enrolled_by_user_id: userId,
    };
    await putJson(kv, P.enrolKey(serviceId, activeStudentId), enrolment);
    enrolledIds.push(activeStudentId);
    await putJson(kv, P.enrolled(serviceId), enrolledIds);
    await raiseServiceDue(kv, offer, activeStudentId, userId);
    return {
      ok: true,
      service_id: serviceId,
      student_id: activeStudentId,
      outcome: 'enrolled',
      waitlist_position: null,
    };
  }

  const waitIds = await listWaitlistStudentIds(kv, serviceId);
  const entry: ServiceWaitlistEntry = {
    id: newWaitId(),
    service_id: serviceId,
    student_id: activeStudentId,
    position: waitIds.length + 1,
    joined_at: new Date().toISOString(),
    joined_by_user_id: userId,
  };
  await putJson(kv, P.waitKey(serviceId, activeStudentId), entry);
  waitIds.push(activeStudentId);
  await putJson(kv, P.waitlist(serviceId), waitIds);
  return {
    ok: true,
    service_id: serviceId,
    student_id: activeStudentId,
    outcome: 'waitlisted',
    waitlist_position: entry.position,
  };
}

export async function promoteServiceWaitlist(kv: KVNamespace, serviceId: string):
  Promise<
    | { ok: true; service_id: string; student_id: string; promoted_from_waitlist: true; enrolment_id: string }
    | { ok: false; code: 'NOT_FOUND' | 'CONFLICT'; message?: string }
  > {
  const offer = await getOffer(kv, serviceId);
  if (!offer) return { ok: false, code: 'NOT_FOUND' };

  const enrolledIds = await listEnrolledStudentIds(kv, serviceId);
  if (enrolledIds.length >= offer.capacity) {
    return { ok: false, code: 'CONFLICT', message: 'No free seat' };
  }

  const waitIds = await listWaitlistStudentIds(kv, serviceId);
  const nextStudentId = waitIds[0];
  if (!nextStudentId) return { ok: false, code: 'NOT_FOUND', message: 'Waitlist empty' };

  const enrolment: ServiceEnrolment = {
    id: newEnrolmentId(),
    service_id: serviceId,
    student_id: nextStudentId,
    enrolled_at: new Date().toISOString(),
    enrolled_by_user_id: 'admin-promote',
  };
  await putJson(kv, P.enrolKey(serviceId, nextStudentId), enrolment);
  enrolledIds.push(nextStudentId);
  await putJson(kv, P.enrolled(serviceId), enrolledIds);

  waitIds.shift();
  await putJson(kv, P.waitlist(serviceId), waitIds);
  await kv.delete(P.waitKey(serviceId, nextStudentId));
  await raiseServiceDue(kv, offer, nextStudentId, 'admin-promote');

  return {
    ok: true,
    service_id: serviceId,
    student_id: nextStudentId,
    promoted_from_waitlist: true,
    enrolment_id: enrolment.id,
  };
}

export async function listStudentServiceMemberships(kv: KVNamespace, studentId: string) {
  const serviceIds = (await getJson<string[]>(kv, P.allIds)) ?? [];
  const enrolled: Array<{ service_id: string; title: string; enrolled_at: string }> = [];
  const waitlisted: Array<{ service_id: string; title: string; position: number; joined_at: string }> = [];

  await Promise.all(serviceIds.flatMap((id) => [getOffer(kv, id), getJson(kv, P.enrolKey(id, studentId))]));
  for (const serviceId of serviceIds) {
    const offer = await getOffer(kv, serviceId);
    if (!offer) continue;
    const enrolment = await getJson<ServiceEnrolment>(kv, P.enrolKey(serviceId, studentId));
    if (enrolment) {
      enrolled.push({
        service_id: serviceId,
        title: offer.title,
        enrolled_at: enrolment.enrolled_at,
      });
      continue;
    }
    const wait = await getJson<ServiceWaitlistEntry>(kv, P.waitKey(serviceId, studentId));
    if (wait) {
      waitlisted.push({
        service_id: serviceId,
        title: offer.title,
        position: wait.position,
        joined_at: wait.joined_at,
      });
    }
  }

  enrolled.sort((a, b) => b.enrolled_at.localeCompare(a.enrolled_at));
  waitlisted.sort((a, b) => a.position - b.position);
  return { enrolled, waitlisted };
}

/** F31 — removes a child from every service and waiting list. Fee dues and payments stay. */
export async function eraseStudentServices(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  const serviceIds = (await getJson<string[]>(kv, P.allIds)) ?? [];
  if (!budget.take(1 + serviceIds.length * 8)) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const id of serviceIds) {
    const keys = [P.enrolKey(id, studentId), P.waitKey(id, studentId)];
    const found = (await Promise.all(keys.map((key) => kv.get(key)))).filter((row) => row != null).length;
    await dropFromIndex(kv, P.enrolled(id), [studentId]);
    await dropFromIndex(kv, P.waitlist(id), [studentId]);
    if (found > 0) for (const key of keys) await kv.delete(key);
    deleted += found;
  }
  return { deleted, complete: true };
}
