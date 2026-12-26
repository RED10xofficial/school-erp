/**
 * F35 — parent–teacher meetings (KV). A slot has a key of its own, so families booking at the same
 * moment never overwrite each other. A child's record says which slots are theirs and wins when the
 * two disagree, so a slot lost in a race is simply not shown as booked.
 *
 * ponytail: the booking lock works inside one Worker isolate, as for fees (F14). Move the slots to
 * D1 with a unique index for a hard guarantee across isolates.
 */
import { withKeyLock } from '../../lib/key-lock';
import { nowIst, todayIst } from '../fees/fees-store';
import type { ErasedPart, OpBudget } from '../retention/expire';
import {
  findTeacherByUserId,
  getClass,
  getDivision,
  getStudent,
  getSubject,
  getTeacher,
  linkedContactStudentView,
  listAllStudents,
  listClassesWithDivisions,
  listClassTeachers,
  listTeachingAssignments,
} from '../roster/roster-store';

export type MeetingInput = {
  title: string;
  date: string;
  start: string;
  end: string;
  slot_minutes: number;
  division_ids: string[];
};
export type Meeting = MeetingInput & { id: string; status: 'open' | 'cancelled'; created_at: string };
export type Outcome = { attended: boolean; note: string; actions: string };

/** Kept beside the key, so one list call shows a whole meeting without opening each slot. */
type SlotMeta = { student_id: string; booked_by: string; attended: boolean | null };
type Slot = SlotMeta & { booked_at: string; note: string; actions: string };
type SlotRow = SlotMeta & { teacher_id: string; time: string };
/** meeting id -> teacher id -> time */
type ChildBookings = Record<string, Record<string, string>>;

const MEETINGS = 'meetings:all';
const slotPrefix = (meetingId: string, teacherId?: string) =>
  `meetings:slot:${meetingId}:${teacherId ? `${teacherId}:` : ''}`;
const slotKey = (meetingId: string, teacherId: string, time: string) => `${slotPrefix(meetingId, teacherId)}${time}`;
const childKey = (studentId: string) => `meetings:child:${studentId}`;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Parents and teachers can read past meetings for this long. */
const DAYS_BACK = 180;
const MAX_DAYS_AHEAD = 180;

const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

/** Typed reads skip the per-request cache, so work that waited for a lock sees the latest data. */
async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key, { type: 'text' });
  return raw ? (JSON.parse(raw) as T) : null;
}

const listMeetings = async (kv: KVNamespace) => (await getJson<Meeting[]>(kv, MEETINGS)) ?? [];
const bookingsOf = async (kv: KVNamespace, studentId: string) =>
  (await getJson<ChildBookings>(kv, childKey(studentId))) ?? {};

async function listSlots(kv: KVNamespace, prefix: string): Promise<SlotRow[]> {
  const rows: SlotRow[] = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list<SlotMeta>({ prefix, cursor });
    for (const { name, metadata } of page.keys) {
      const [, , , teacher_id, ...time] = name.split(':');
      if (metadata) rows.push({ ...metadata, teacher_id: teacher_id!, time: time.join(':') });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return rows;
}

async function putSlot(kv: KVNamespace, key: string, slot: Slot): Promise<void> {
  const { student_id, booked_by, attended } = slot;
  await kv.put(key, JSON.stringify(slot), { metadata: { student_id, booked_by, attended } satisfies SlotMeta });
}

/** Changes a child's bookings; two guardians may be booking for the same child. */
const changeBookings = (kv: KVNamespace, studentId: string, change: (bookings: ChildBookings) => void) =>
  withKeyLock(childKey(studentId), async () => {
    const bookings = await bookingsOf(kv, studentId);
    change(bookings);
    const kept = Object.fromEntries(Object.entries(bookings).filter(([, own]) => Object.keys(own).length > 0));
    if (Object.keys(kept).length > 0) await kv.put(childKey(studentId), JSON.stringify(kept));
    else await kv.delete(childKey(studentId));
  });

export function slotTimes({ start, end, slot_minutes }: Pick<MeetingInput, 'start' | 'end' | 'slot_minutes'>): string[] {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const times: string[] = [];
  for (let at = minutes(start); at + slot_minutes <= minutes(end); at += slot_minutes) {
    times.push(`${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`);
  }
  return times;
}

const started = (meeting: Meeting, time: string) => `${meeting.date}T${time}` <= nowIst();
/** The app and the office follow this instead of their own clock. */
const isOver = (meeting: Meeting) => started(meeting, meeting.end);

type ClassTeaching = { subject_ids: Set<string>; class_teacher: boolean };

/** Who teaches each class now: subject teachers and the class teacher. */
async function teachersByDivision(kv: KVNamespace): Promise<(divisionId: string) => Map<string, ClassTeaching>> {
  const today = todayIst();
  const [assignments, classTeachers] = await Promise.all([listTeachingAssignments(kv), listClassTeachers(kv)]);
  const active = assignments.filter((a) => a.ends_on == null || a.ends_on >= today);
  return (divisionId) => {
    const teachers = new Map<string, ClassTeaching>();
    const entry = (id: string) => {
      const found = teachers.get(id) ?? { subject_ids: new Set<string>(), class_teacher: false };
      teachers.set(id, found);
      return found;
    };
    for (const row of classTeachers) if (row.division_id === divisionId) entry(row.teacher_id).class_teacher = true;
    for (const row of active) if (row.division_id === divisionId) entry(row.teacher_id).subject_ids.add(row.subject_id);
    return teachers;
  };
}

type Fail<Code extends string> = { ok: false; code: Code };

// --- Office ---

export async function adminMeetings(kv: KVNamespace) {
  const meetings = await listMeetings(kv);
  const rows = await Promise.all(
    meetings.map(async (m) => ({
      ...m,
      over: isOver(m),
      booked: (await listSlots(kv, slotPrefix(m.id))).length,
    })),
  );
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start));
}

/** Who booked with whom, and who came. What was discussed stays between the teacher and the family. */
export async function adminMeeting(kv: KVNamespace, id: string) {
  const meeting = (await listMeetings(kv)).find((m) => m.id === id);
  if (!meeting) return null;
  const [slots, teachersIn, classes, students] = await Promise.all([
    listSlots(kv, slotPrefix(id)),
    teachersByDivision(kv),
    listClassesWithDivisions(kv),
    listAllStudents(kv),
  ]);
  const labels = new Map(classes.flatMap((k) => k.divisions.map((d) => [d.id, `${k.name} ${d.name}`] as const)));
  const byId = new Map(students.map((s) => [s.id, s]));
  const teaching = new Map<string, string[]>();
  for (const divisionId of meeting.division_ids) {
    for (const teacherId of teachersIn(divisionId).keys()) {
      teaching.set(teacherId, [...(teaching.get(teacherId) ?? []), labels.get(divisionId) ?? '']);
    }
  }
  // Bookings made before a handover stay visible.
  for (const { teacher_id } of slots) if (!teaching.has(teacher_id)) teaching.set(teacher_id, []);

  const invited = students.filter((s) => s.status === 'active' && meeting.division_ids.includes(s.division_id));
  const withBooking = new Set(slots.map((s) => s.student_id));
  const teachers = await Promise.all(
    [...teaching].map(async ([teacher_id, class_labels]) => ({
      teacher_id,
      name: (await getTeacher(kv, teacher_id))?.display_name ?? '',
      class_labels,
      bookings: slots
        .filter((s) => s.teacher_id === teacher_id)
        .map(({ time, student_id, attended }) => {
          const student = byId.get(student_id);
          return {
            time,
            student_name: student?.name ?? '',
            class_label: labels.get(student?.division_id ?? '') ?? '',
            attended,
          };
        })
        .sort((a, b) => a.time.localeCompare(b.time)),
    })),
  );
  return {
    ...meeting,
    slots_per_teacher: slotTimes(meeting).length,
    students: invited.length,
    students_booked: invited.filter((s) => withBooking.has(s.id)).length,
    teachers: teachers.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

type SaveFailure = Fail<'NOT_FOUND' | 'BAD_CLASS' | 'BAD_DATE' | 'BAD_TIMES' | 'OVERLAP' | 'HAS_BOOKINGS' | 'CLOSED'>;

/** Creates a meeting, or changes it when `id` is given. */
export async function saveMeeting(
  kv: KVNamespace,
  input: MeetingInput,
  id?: string,
): Promise<{ ok: true; id: string } | SaveFailure> {
  const divisions = await Promise.all(input.division_ids.map((d) => getDivision(kv, d)));
  if (divisions.some((d) => d === null)) return { ok: false, code: 'BAD_CLASS' };
  if (slotTimes(input).length === 0) return { ok: false, code: 'BAD_TIMES' };

  const save = () =>
    withKeyLock(MEETINGS, async (): Promise<{ ok: true; id: string } | SaveFailure> => {
      const meetings = await listMeetings(kv);
      const current = meetings.find((m) => m.id === id);
      if (id && !current) return { ok: false, code: 'NOT_FOUND' };
      if (current && (current.status === 'cancelled' || isOver(current))) return { ok: false, code: 'CLOSED' };

      const moved =
        !current ||
        (['date', 'start', 'end', 'slot_minutes'] as const).some((field) => current[field] !== input[field]);
      const today = todayIst();
      if (moved && (`${input.date}T${input.start}` <= nowIst() || input.date > addDays(today, MAX_DAYS_AHEAD))) {
        return { ok: false, code: 'BAD_DATE' };
      }
      // One meeting at a time, so no parent or teacher has to be in two places.
      const overlap = meetings.some(
        (m) =>
          m.id !== id && m.status === 'open' && m.date === input.date && m.start < input.end && input.start < m.end,
      );
      if (moved && overlap) return { ok: false, code: 'OVERLAP' };
      if (current) {
        const lessClasses = current.division_ids.some((d) => !input.division_ids.includes(d));
        if ((moved || lessClasses) && (await listSlots(kv, slotPrefix(current.id))).length > 0) {
          return { ok: false, code: 'HAS_BOOKINGS' };
        }
      }
      const meeting: Meeting = {
        ...input,
        id: current?.id ?? `ptm_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`,
        status: 'open',
        created_at: current?.created_at ?? new Date().toISOString(),
      };
      await kv.put(MEETINGS, JSON.stringify([...meetings.filter((m) => m.id !== meeting.id), meeting]));
      return { ok: true, id: meeting.id };
    });
  return id ? withKeyLock(id, save) : save();
}

/** With bookings the meeting stays, marked as cancelled, so families can see it is off. */
export async function cancelMeeting(
  kv: KVNamespace,
  id: string,
): Promise<{ ok: true; removed: boolean } | Fail<'NOT_FOUND' | 'CLOSED'>> {
  return withKeyLock(id, () =>
    withKeyLock(MEETINGS, async () => {
      const meetings = await listMeetings(kv);
      const current = meetings.find((m) => m.id === id);
      if (!current) return { ok: false, code: 'NOT_FOUND' };
      if (current.status === 'cancelled' || isOver(current)) return { ok: false, code: 'CLOSED' };
      const removed = (await listSlots(kv, slotPrefix(id))).length === 0;
      const next = removed
        ? meetings.filter((m) => m.id !== id)
        : meetings.map((m) => (m.id === id ? { ...m, status: 'cancelled' as const } : m));
      await kv.put(MEETINGS, JSON.stringify(next));
      return { ok: true, removed };
    }),
  );
}

/** F58 — children with a booked time in a meeting on one of these days. */
export async function bookedOn(kv: KVNamespace, days: string[]): Promise<string[]> {
  const meetings = (await listMeetings(kv)).filter((m) => m.status === 'open' && days.includes(m.date));
  const slots = await Promise.all(meetings.map((m) => listSlots(kv, slotPrefix(m.id))));
  return slots.flat().map((s) => s.student_id);
}

// --- Parents and teachers ---

const summary = (meeting: Meeting) => {
  const { id, title, date, start, end, slot_minutes, status } = meeting;
  return { id, title, date, start, end, slot_minutes, status, over: isOver(meeting) };
};

const byDate = (a: Meeting, b: Meeting) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start);

async function recentMeetings(kv: KVNamespace): Promise<Meeting[]> {
  const from = addDays(todayIst(), -DAYS_BACK);
  return (await listMeetings(kv)).filter((m) => m.date >= from).sort(byDate);
}

export async function teacherMeetings(kv: KVNamespace, userId: string) {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return [];
  const [meetings, teachersIn] = await Promise.all([recentMeetings(kv), teachersByDivision(kv)]);
  const rows = await Promise.all(
    meetings.map(async (m) => {
      const booked = (await listSlots(kv, slotPrefix(m.id, teacher.id))).length;
      const invited = m.status === 'open' && m.division_ids.some((d) => teachersIn(d).has(teacher.id));
      return booked > 0 || invited ? { ...summary(m), slots: slotTimes(m).length, booked } : null;
    }),
  );
  return rows.filter((row) => row !== null);
}

export async function teacherMeeting(kv: KVNamespace, userId: string, id: string) {
  const [teacher, meetings] = await Promise.all([findTeacherByUserId(kv, userId), recentMeetings(kv)]);
  const meeting = meetings.find((m) => m.id === id);
  if (!teacher || !meeting) return null;
  const bookings = await Promise.all(
    (await listSlots(kv, slotPrefix(id, teacher.id))).map(async ({ time, student_id }) => {
      const [slot, student] = await Promise.all([
        getJson<Slot>(kv, slotKey(id, teacher.id, time)),
        getStudent(kv, student_id),
      ]);
      if (!slot || !student) return null;
      const [klass, division] = await Promise.all([
        getClass(kv, student.class_id),
        getDivision(kv, student.division_id),
      ]);
      return {
        time,
        student_id,
        student_name: student.name,
        class_label: `${klass?.name ?? ''} ${division?.name ?? ''}`.trim(),
        attended: slot.attended,
        note: slot.note,
        actions: slot.actions,
        started: started(meeting, time),
      };
    }),
  );
  const booked = new Map(bookings.flatMap((b) => (b ? [[b.time, b] as const] : [])));
  return {
    ...summary(meeting),
    slots: slotTimes(meeting).map((time) => ({ time, booking: booked.get(time) ?? null })),
  };
}

/** The teacher records whether the parent came and what was agreed; the family can read it. */
export async function recordOutcome(
  kv: KVNamespace,
  userId: string,
  id: string,
  time: string,
  studentId: string,
  outcome: Outcome,
): Promise<{ ok: true } | Fail<'NOT_FOUND' | 'CLOSED' | 'TOO_EARLY'>> {
  const teacher = await findTeacherByUserId(kv, userId);
  return withKeyLock(id, async () => {
    const meeting = (await recentMeetings(kv)).find((m) => m.id === id);
    if (!teacher || !meeting) return { ok: false, code: 'NOT_FOUND' };
    if (meeting.status === 'cancelled') return { ok: false, code: 'CLOSED' };
    const key = slotKey(id, teacher.id, time);
    const slot = await getJson<Slot>(kv, key);
    // The slot may have gone to another family while the teacher was writing.
    if (slot?.student_id !== studentId) return { ok: false, code: 'NOT_FOUND' };
    if (!started(meeting, time)) return { ok: false, code: 'TOO_EARLY' };
    await putSlot(kv, key, { ...slot, ...outcome });
    return { ok: true };
  });
}

export async function childMeetings(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };
  const [meetings, bookings, teachersIn] = await Promise.all([
    recentMeetings(kv),
    bookingsOf(kv, studentId),
    teachersByDivision(kv),
  ]);
  const teaching = teachersIn(student.division_id);

  const rows = await Promise.all(
    meetings.map(async (meeting) => {
      const own = bookings[meeting.id] ?? {};
      const invited = meeting.division_ids.includes(student.division_id);
      const upcoming = meeting.status === 'open' && !isOver(meeting);
      // Past and cancelled meetings are shown only to families that had booked.
      if (Object.keys(own).length === 0 && !(invited && upcoming)) return null;

      const slots = upcoming ? await listSlots(kv, slotPrefix(meeting.id)) : [];
      const busy = new Set([
        ...Object.values(own),
        ...slots.filter((s) => s.booked_by === userId).map((s) => s.time),
      ]);
      const open = slotTimes(meeting).filter((time) => !busy.has(time) && !started(meeting, time));
      const ids = new Set([...(invited && upcoming ? teaching.keys() : []), ...Object.keys(own)]);
      const teachers = await Promise.all(
        [...ids].map(async (teacher_id) => {
          const time = own[teacher_id];
          const [teacher, slot] = await Promise.all([
            getTeacher(kv, teacher_id),
            time ? getJson<Slot>(kv, slotKey(meeting.id, teacher_id, time)) : null,
          ]);
          const role = teaching.get(teacher_id);
          const booking =
            time && slot?.student_id === studentId
              ? { time, attended: slot.attended, note: slot.note, actions: slot.actions }
              : null;
          const available = invited && role !== undefined && teacher?.status === 'active';
          if (!booking && !available) return null;
          const taken = new Set(slots.filter((s) => s.teacher_id === teacher_id).map((s) => s.time));
          const subjects = await Promise.all([...(role?.subject_ids ?? [])].map((s) => getSubject(kv, s)));
          return {
            teacher_id,
            name: teacher?.display_name ?? '',
            subjects: subjects.flatMap((s) => (s ? [s.name] : [])),
            class_teacher: role?.class_teacher ?? false,
            /** False when the teacher no longer teaches this class: the booking can only be cancelled. */
            available,
            can_change: upcoming && !(booking && (booking.attended !== null || started(meeting, booking.time))),
            booking,
            free: available && upcoming ? open.filter((slotTime) => !taken.has(slotTime)) : [],
          };
        }),
      );
      const shown = teachers
        .filter((row) => row !== null)
        .sort((a, b) => Number(b.class_teacher) - Number(a.class_teacher) || a.name.localeCompare(b.name));
      return shown.length > 0 ? { ...summary(meeting), teachers: shown } : null;
    }),
  );
  return { ok: true as const, data: rows.filter((row) => row !== null) };
}

type BookFailure = Fail<
  'NOT_LINKED' | 'FROZEN' | 'NOT_FOUND' | 'CLOSED' | 'TOO_LATE' | 'SLOT_TAKEN' | 'CLASH' | 'VALIDATION_ERROR'
>;

/** Books, changes (`time`) or cancels (`null`) the child's slot with one teacher. */
export async function bookSlot(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  id: string,
  teacherId: string,
  time: string | null,
): Promise<{ ok: true } | BookFailure> {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  return withKeyLock(id, async (): Promise<{ ok: true } | BookFailure> => {
    const [meetings, bookings, student] = await Promise.all([
      listMeetings(kv),
      bookingsOf(kv, studentId),
      getStudent(kv, studentId),
    ]);
    const meeting = meetings.find((m) => m.id === id);
    if (!meeting || !student) return { ok: false, code: 'NOT_FOUND' };
    if (meeting.status === 'cancelled') return { ok: false, code: 'CLOSED' };

    const own = bookings[id] ?? {};
    const current = own[teacherId];
    const oldKey = current ? slotKey(id, teacherId, current) : null;
    const oldSlot = oldKey ? await getJson<Slot>(kv, oldKey) : null;
    const old = oldSlot?.student_id === studentId ? oldSlot : null;
    if (current && old && (old.attended !== null || started(meeting, current))) return { ok: false, code: 'TOO_LATE' };

    if (time === null) {
      if (!current) return { ok: false, code: 'NOT_FOUND' };
      if (old) await kv.delete(oldKey!);
      await changeBookings(kv, studentId, (all) => delete all[id]?.[teacherId]);
      return { ok: true };
    }

    const teachers = (await teachersByDivision(kv))(student.division_id);
    const teacher = await getTeacher(kv, teacherId);
    if (!meeting.division_ids.includes(student.division_id) || !teachers.has(teacherId) || teacher?.status !== 'active') {
      return { ok: false, code: 'NOT_FOUND' };
    }
    if (!slotTimes(meeting).includes(time)) return { ok: false, code: 'VALIDATION_ERROR' };
    if (started(meeting, time)) return { ok: false, code: 'TOO_LATE' };
    if (old && current === time) return { ok: true };

    const key = slotKey(id, teacherId, time);
    const taken = await getJson<Slot>(kv, key);
    if (taken && taken.student_id !== studentId) return { ok: false, code: 'SLOT_TAKEN' };
    // The child's other teachers, and this parent's other children.
    const clash =
      Object.entries(own).some(([other, at]) => other !== teacherId && at === time) ||
      (await listSlots(kv, slotPrefix(id))).some(
        (s) => s.time === time && s.booked_by === userId && s.student_id !== studentId,
      );
    if (clash) return { ok: false, code: 'CLASH' };

    await putSlot(kv, key, {
      student_id: studentId,
      booked_by: userId,
      booked_at: new Date().toISOString(),
      attended: null,
      note: '',
      actions: '',
    });
    await changeBookings(kv, studentId, (all) => {
      all[id] = { ...all[id], [teacherId]: time };
    });
    if (old) await kv.delete(oldKey!);
    return { ok: true };
  });
}

// --- Retention (F29) and erasure (F31) ---

/** Deletes meetings held before the cutoff, with their bookings and notes. */
export async function purgeMeetings(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  const before = cutoff.slice(0, 10);
  let deleted = 0;
  if (!budget.take(1)) return { deleted, complete: false };
  for (const { id } of (await listMeetings(kv)).filter((m) => m.date < before)) {
    if (!budget.take(4)) return { deleted, complete: false };
    for (const slot of await listSlots(kv, slotPrefix(id))) {
      if (!budget.take(3)) return { deleted, complete: false };
      await changeBookings(kv, slot.student_id, (all) => delete all[id]);
      await kv.delete(slotKey(id, slot.teacher_id, slot.time));
    }
    await withKeyLock(MEETINGS, async () => {
      const rest = (await listMeetings(kv)).filter((m) => m.id !== id);
      await kv.put(MEETINGS, JSON.stringify(rest));
    });
    deleted += 1;
  }
  return { deleted, complete: true };
}

/** Deletes a child's bookings with what the teachers wrote about them. */
export async function eraseStudentMeetings(
  kv: KVNamespace,
  studentId: string,
  budget: OpBudget,
): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const [id, own] of Object.entries(await bookingsOf(kv, studentId))) {
    for (const [teacherId, time] of Object.entries(own)) {
      if (!budget.take(4)) return { deleted, complete: false };
      const key = slotKey(id, teacherId, time);
      if ((await getJson<Slot>(kv, key))?.student_id === studentId) await kv.delete(key);
      await changeBookings(kv, studentId, (all) => delete all[id]?.[teacherId]);
      deleted += 1;
    }
  }
  return { deleted, complete: true };
}
