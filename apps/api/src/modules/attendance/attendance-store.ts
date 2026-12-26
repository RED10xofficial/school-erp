import { appendAuditEvent } from '../auth/audit-store';
import { nowIst, todayIst } from '../fees/fees-store';
import { deleteRecords, type ErasedPart, type OpBudget } from '../retention/expire';
import { placementOn } from '../roster/placements';
import type { StudentRecord } from '../roster/roster-store';
import {
  findClassTeacherForTeacher,
  findTeacherByUserId,
  getClass,
  getDivision,
  getStudent,
  listAllStudents,
  listClassesWithDivisions,
  listStudentsInDivision,
} from '../roster/roster-store';
import { coverAccess } from '../staff-leave/cover-store';

export type AttendanceMarkStatus = 'present' | 'absent' | 'leave';
export type AttendanceStatus = AttendanceMarkStatus | 'unmarked';
export type DayHalf = 'morning' | 'afternoon';

type StoredMark = {
  student_id: string;
  division_id: string;
  date: string;
  /** `unmarked` only with `half_leave`: approved ahead, the register has not been kept yet. */
  status: AttendanceStatus;
  /** HH:MM in India, only with `present`: the child came late (F36). */
  late_at?: string;
  /** Approved leave for half of the day (F49). It stays when the status is changed. */
  half_leave?: DayHalf;
  updated_at: string;
  updated_by_user_id: string;
  changed_by: 'class_teacher' | 'substitute' | 'admin';
};

type DayMeta = {
  division_id: string;
  date: string;
  submitted_at: string;
  submitted_by_user_id: string;
};

/** Kept in the KV list, so attendance is counted without reading every mark (low-attendance.ts). */
export type MarkMetadata = { status: AttendanceStatus; half?: true };

type ParentDay = {
  date: string;
  status: AttendanceStatus;
  late_at: string | null;
  half_leave: DayHalf | null;
  label: string;
};

/** How much of a day the child was there: half, when the other half was approved leave (F49). */
export const presentShare = (status: AttendanceStatus, half: unknown): number =>
  status !== 'present' ? 0 : half ? 0.5 : 1;

export const MARK_PREFIX = 'attendance:mark:';
const markKey = (divisionId: string, date: string, studentId: string) =>
  `${MARK_PREFIX}${divisionId}:${date}:${studentId}`;
const dayKey = (divisionId: string, date: string) => `attendance:day:${divisionId}:${date}`;

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

function admissionDate(student: StudentRecord): string {
  return student.admitted_on ?? '1970-01-01';
}

function isBeforeAdmission(student: StudentRecord, date: string): boolean {
  return date < admissionDate(student);
}

export function resolveStudentStatus(
  student: StudentRecord,
  date: string,
  mark: StoredMark | null,
): { status: AttendanceStatus; late_at: string | null; half_leave: DayHalf | null; editable: boolean } {
  if (isBeforeAdmission(student, date)) {
    return { status: 'unmarked', late_at: null, half_leave: null, editable: false };
  }
  if (!mark) return { status: 'unmarked', late_at: null, half_leave: null, editable: true };
  return {
    status: mark.status,
    late_at: mark.late_at ?? null,
    half_leave: mark.status === 'leave' ? null : (mark.half_leave ?? null),
    editable: true,
  };
}

async function putMark(kv: KVNamespace, mark: StoredMark): Promise<void> {
  const metadata: MarkMetadata = { status: mark.status, ...(mark.half_leave ? { half: true } : {}) };
  await kv.put(markKey(mark.division_id, mark.date, mark.student_id), JSON.stringify(mark), { metadata });
}

/**
 * The late time to save with a mark. `undefined` keeps the one already there: an app from before
 * F36 does not know about it, and saving the register again must not wipe it.
 */
function lateFor(
  status: AttendanceMarkStatus,
  lateAt: string | null | undefined,
  previous: StoredMark | null,
): { late_at?: string } {
  if (status !== 'present') return {};
  const time = lateAt === undefined ? previous?.late_at : lateAt;
  return time ? { late_at: time } : {};
}

const halfOf = (previous: StoredMark | null) => (previous?.half_leave ? { half_leave: previous.half_leave } : {});

/** A child cannot have arrived at a time that has not come yet. */
const isFutureLate = (date: string, lateAt: string | null | undefined) =>
  Boolean(lateAt) && `${date}T${lateAt}` > nowIst();

async function getMark(
  kv: KVNamespace,
  divisionId: string,
  date: string,
  studentId: string,
): Promise<StoredMark | null> {
  return getJson<StoredMark>(kv, markKey(divisionId, date, studentId));
}

async function getDayMeta(kv: KVNamespace, divisionId: string, date: string): Promise<DayMeta | null> {
  return getJson<DayMeta>(kv, dayKey(divisionId, date));
}

export async function getTodayStatusForStudent(
  kv: KVNamespace,
  student: StudentRecord,
  date = new Date().toISOString().slice(0, 10),
): Promise<{ status: AttendanceStatus; late_at: string | null; half_leave: DayHalf | null }> {
  const mark = await getMark(kv, placementOn(student, date).division_id, date, student.id);
  return resolveStudentStatus(student, date, mark);
}

type TeacherContext =
  | {
      ok: true;
      role: 'class_teacher' | 'substitute';
      teacherId: string;
      classTeacher: { class_id: string; division_id: string };
      className: string;
      divisionName: string;
    }
  | { ok: false; code: 'NOT_TEACHER' | 'NO_CLASS_TEACHER' };

export async function resolveTeacherContext(
  kv: KVNamespace,
  userId: string,
): Promise<TeacherContext> {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return { ok: false, code: 'NOT_TEACHER' };
  const classTeacher = await findClassTeacherForTeacher(kv, teacher.id);
  if (!classTeacher) return { ok: false, code: 'NO_CLASS_TEACHER' };
  const klass = await getClass(kv, classTeacher.class_id);
  const division = await getDivision(kv, classTeacher.division_id);
  return {
    ok: true,
    role: 'class_teacher',
    teacherId: teacher.id,
    classTeacher,
    className: klass?.name ?? '',
    divisionName: division?.name ?? '',
  };
}

/**
 * Who may keep the attendance of a class: its class teacher, and today also the substitute chosen
 * for it while the class teacher is on leave (F40). Without a class: the teacher's own.
 */
async function resolveRegister(
  kv: KVNamespace,
  userId: string,
  date: string,
  divisionId?: string,
): Promise<TeacherContext | { ok: false; code: 'FORBIDDEN' }> {
  const own = await resolveTeacherContext(kv, userId);
  if (!divisionId || (own.ok && own.classTeacher.division_id === divisionId)) return own;
  const teacher = await findTeacherByUserId(kv, userId);
  const division = await getDivision(kv, divisionId);
  if (teacher && division && date === todayIst() && (await coverAccess(kv, teacher.id, divisionId))?.register) {
    return {
      ok: true,
      role: 'substitute',
      teacherId: teacher.id,
      classTeacher: { class_id: division.class_id, division_id: divisionId },
      className: (await getClass(kv, division.class_id))?.name ?? '',
      divisionName: division.name,
    };
  }
  return own.ok ? { ok: false, code: 'FORBIDDEN' } : own;
}

function enqueueRenotify(kv: KVNamespace, studentId: string, date: string): boolean {
  void kv.put(`attendance:notify:${studentId}:${date}`, new Date().toISOString());
  return true;
}

export async function getTeacherAttendanceSheet(
  kv: KVNamespace,
  userId: string,
  date: string,
  divisionId?: string,
) {
  const ctx = await resolveRegister(kv, userId, date, divisionId);
  if (!ctx.ok) {
    return { ok: false as const, code: ctx.code };
  }

  const students = await listStudentsInDivision(kv, ctx.classTeacher.division_id, { on: date });
  const dayMeta = await getDayMeta(kv, ctx.classTeacher.division_id, date);
  const rows = [];
  // Asked for together, so they go out as bulk reads; the loop takes them from the request cache.
  await Promise.all(students.map((s) => getMark(kv, ctx.classTeacher.division_id, date, s.id)));
  for (const student of students) {
    const mark = await getMark(kv, ctx.classTeacher.division_id, date, student.id);
    const resolved = resolveStudentStatus(student, date, mark);
    rows.push({
      student_id: student.id,
      display_name: student.name,
      status: resolved.status,
      late_at: resolved.late_at,
      half_leave: resolved.half_leave,
      editable: resolved.editable,
      admission_date: admissionDate(student),
    });
  }

  return {
    ok: true as const,
    sheet: {
      date,
      class_division: {
        division_id: ctx.classTeacher.division_id,
        class_name: ctx.className,
        division_name: ctx.divisionName,
      },
      submitted: Boolean(dayMeta),
      class_teacher_assigned: true,
      students: rows,
    },
  };
}

export type SavedMark = { student_id: string; status: AttendanceMarkStatus; late_at: string | null };

export async function submitTeacherAttendanceDay(
  kv: KVNamespace,
  userId: string,
  input: {
    date: string;
    division_id?: string;
    marks: Array<{ student_id: string; status: AttendanceMarkStatus; late_at?: string | null }>;
  },
) {
  const ctx = await resolveRegister(kv, userId, input.date, input.division_id);
  if (!ctx.ok) {
    return { ok: false as const, code: ctx.code };
  }

  const students = await listStudentsInDivision(kv, ctx.classTeacher.division_id, { on: input.date });
  const studentIds = new Set(students.map((s) => s.id));
  const now = new Date().toISOString();
  if (input.marks.some((m) => isFutureLate(input.date, m.late_at))) {
    return { ok: false as const, code: 'LATE_FUTURE' as const };
  }

  const saved: SavedMark[] = [];
  await Promise.all(input.marks.map((m) => getMark(kv, ctx.classTeacher.division_id, input.date, m.student_id)));
  for (const mark of input.marks) {
    if (!studentIds.has(mark.student_id)) {
      return { ok: false as const, code: 'INVALID_STUDENT' as const };
    }
    const student = students.find((s) => s.id === mark.student_id)!;
    if (isBeforeAdmission(student, input.date)) {
      return { ok: false as const, code: 'INVALID_STUDENT' as const };
    }
    const previous = await getMark(kv, ctx.classTeacher.division_id, input.date, mark.student_id);
    const late = lateFor(mark.status, mark.late_at, previous);
    const stored: StoredMark = {
      student_id: mark.student_id,
      division_id: ctx.classTeacher.division_id,
      date: input.date,
      status: mark.status,
      ...late,
      ...halfOf(previous),
      updated_at: now,
      updated_by_user_id: userId,
      changed_by: ctx.role,
    };
    await putMark(kv, stored);
    saved.push({ student_id: mark.student_id, status: mark.status, late_at: late.late_at ?? null });
    enqueueRenotify(kv, mark.student_id, input.date);
  }

  await putJson(kv, dayKey(ctx.classTeacher.division_id, input.date), {
    division_id: ctx.classTeacher.division_id,
    date: input.date,
    submitted_at: now,
    submitted_by_user_id: userId,
  } satisfies DayMeta);

  return {
    ok: true as const,
    result: {
      date: input.date,
      submitted_at: now,
      mark_count: input.marks.length,
    },
    saved,
  };
}

export async function patchTeacherAttendanceMark(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  input: { date: string; status: AttendanceMarkStatus; late_at?: string | null },
) {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };

  const { division_id } = placementOn(student, input.date);
  const auth = await resolveRegister(kv, userId, input.date, division_id);
  if (!auth.ok) {
    if ('code' in auth && auth.code === 'FORBIDDEN') {
      return { ok: false as const, code: 'FORBIDDEN' as const };
    }
    return { ok: false as const, code: auth.code };
  }

  if (isBeforeAdmission(student, input.date)) {
    return { ok: false as const, code: 'INVALID_STATUS' as const };
  }

  if (isFutureLate(input.date, input.late_at)) return { ok: false as const, code: 'LATE_FUTURE' as const };

  const previous = await getMark(kv, division_id, input.date, studentId);
  const late = lateFor(input.status, input.late_at, previous);
  const previousStatus: AttendanceStatus = previous?.status ?? 'unmarked';
  const now = new Date().toISOString();

  const stored: StoredMark = {
    student_id: studentId,
    division_id,
    date: input.date,
    status: input.status,
    ...late,
    ...halfOf(previous),
    updated_at: now,
    updated_by_user_id: userId,
    changed_by: auth.role,
  };
  await putMark(kv, stored);

  const audit = await appendAuditEvent(kv, {
    actorUserId: userId,
    action: 'attendance.correct',
    meta: {
      student_id: studentId,
      date: input.date,
      previous_status: previousStatus,
      status: input.status,
      ...late,
    },
  });

  const statusChanged = previousStatus !== input.status;
  const renotify_enqueued = statusChanged
    ? enqueueRenotify(kv, studentId, input.date)
    : false;

  return {
    ok: true as const,
    result: {
      student_id: studentId,
      date: input.date,
      status: input.status,
      late_at: late.late_at ?? null,
      previous_status: previousStatus,
      audit_id: audit.id,
      renotify_enqueued,
    },
  };
}

export async function getAdminAttendanceDay(kv: KVNamespace, divisionId: string, date: string) {
  const division = await getDivision(kv, divisionId);
  if (!division) return { ok: false as const, code: 'NOT_FOUND' as const };
  const klass = await getClass(kv, division.class_id);
  const students = await listStudentsInDivision(kv, divisionId, { includeLeft: true, on: date });
  const rows = [];
  await Promise.all(students.map((s) => getMark(kv, divisionId, date, s.id)));
  for (const student of students) {
    const mark = await getMark(kv, divisionId, date, student.id);
    if (student.status !== 'active' && !mark) continue;
    const resolved = resolveStudentStatus(student, date, mark);
    rows.push({
      student_id: student.id,
      display_name: student.name,
      status: resolved.status,
      late_at: resolved.late_at,
      half_leave: resolved.half_leave,
      last_changed_by: mark?.changed_by ?? null,
      editable: resolved.editable,
    });
  }
  return {
    ok: true as const,
    day: {
      date,
      class_division: {
        division_id: divisionId,
        class_name: klass?.name ?? '',
        division_name: division.name,
      },
      students: rows,
    },
  };
}

export async function getAdminAttendanceSchoolDay(kv: KVNamespace, date: string) {
  const classes = await listClassesWithDivisions(kv);
  const groups: Array<{
    division_id: string;
    class_name: string;
    division_name: string;
    students: Array<{
      student_id: string;
      display_name: string;
      status: AttendanceStatus;
      late_at: string | null;
      half_leave: DayHalf | null;
      last_changed_by: StoredMark['changed_by'] | null;
      editable: boolean;
    }>;
  }> = [];

  // All classes at once, so their reads share bulk calls.
  const days = new Map(
    await Promise.all(
      classes.flatMap((k) => k.divisions).map(async (d) => [d.id, await getAdminAttendanceDay(kv, d.id, date)] as const),
    ),
  );
  for (const klass of classes) {
    for (const division of klass.divisions) {
      const result = days.get(division.id)!;
      if (!result.ok) continue;
      groups.push({
        division_id: division.id,
        class_name: klass.name,
        division_name: division.name,
        students: result.day.students,
      });
    }
  }

  groups.sort((a, b) =>
    a.class_name === b.class_name
      ? a.division_name.localeCompare(b.division_name)
      : a.class_name.localeCompare(b.class_name),
  );

  return { ok: true as const, school_day: { date, groups } };
}

export async function adminOverrideAttendance(
  kv: KVNamespace,
  adminUserId: string,
  input: {
    student_id: string;
    division_id: string;
    date: string;
    status: AttendanceMarkStatus;
    late_at?: string | null;
    reason?: string;
  },
) {
  const student = await getStudent(kv, input.student_id);
  if (!student || placementOn(student, input.date).division_id !== input.division_id) {
    return { ok: false as const, code: 'NOT_FOUND' as const };
  }
  if (isBeforeAdmission(student, input.date)) {
    return { ok: false as const, code: 'INVALID_STATUS' as const };
  }

  if (isFutureLate(input.date, input.late_at)) return { ok: false as const, code: 'LATE_FUTURE' as const };

  const previous = await getMark(kv, input.division_id, input.date, input.student_id);
  const late = lateFor(input.status, input.late_at, previous);
  const previousStatus: AttendanceStatus = previous?.status ?? 'unmarked';
  const now = new Date().toISOString();

  const stored: StoredMark = {
    student_id: input.student_id,
    division_id: input.division_id,
    date: input.date,
    status: input.status,
    ...late,
    ...halfOf(previous),
    updated_at: now,
    updated_by_user_id: adminUserId,
    changed_by: 'admin',
  };
  await putMark(kv, stored);

  const audit = await appendAuditEvent(kv, {
    actorUserId: adminUserId,
    action: 'attendance.admin_override',
    meta: {
      student_id: input.student_id,
      date: input.date,
      previous_status: previousStatus,
      status: input.status,
      ...late,
      reason: input.reason ?? '',
    },
  });

  const renotify_enqueued =
    previousStatus !== input.status ? enqueueRenotify(kv, input.student_id, input.date) : false;

  return {
    ok: true as const,
    result: {
      student_id: input.student_id,
      date: input.date,
      status: input.status,
      late_at: late.late_at ?? null,
      previous_status: previousStatus,
      audit_id: audit.id,
      renotify_enqueued,
    },
  };
}

export async function listLinkedContactAttendance(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  opts?: { limit?: number },
) {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };

  const limit = Math.min(Math.max(opts?.limit ?? 30, 1), 60);
  const items: ParentDay[] = [];
  const today = new Date().toISOString().slice(0, 10);

  const days = Array.from({ length: limit }, (_, i) => {
    const d = new Date(`${today}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() - i);
    return d.toISOString().slice(0, 10);
  });
  await Promise.all(days.map((date) => getMark(kv, placementOn(student, date).division_id, date, studentId)));

  for (const date of days) {
    const mark = await getMark(kv, placementOn(student, date).division_id, date, studentId);
    const resolved = resolveStudentStatus(student, date, mark);
    items.push({
      date,
      status: resolved.status,
      late_at: resolved.late_at,
      half_leave: resolved.half_leave,
      label: resolved.status.charAt(0).toUpperCase() + resolved.status.slice(1),
    });
  }

  return { ok: true as const, items };
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidAttendanceMonth(month: string): boolean {
  return MONTH_RE.test(month);
}

export async function listLinkedContactAttendanceMonth(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  month: string,
) {
  if (!MONTH_RE.test(month)) return { ok: false as const, code: 'INVALID_MONTH' as const };

  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };

  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const mon = Number(monthStr);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const items: ParentDay[] = [];

  const days = Array.from({ length: daysInMonth }, (_, i) => `${yearStr}-${monthStr}-${String(i + 1).padStart(2, '0')}`);
  await Promise.all(days.map((date) => getMark(kv, placementOn(student, date).division_id, date, studentId)));

  for (const date of days) {
    const mark = await getMark(kv, placementOn(student, date).division_id, date, studentId);
    const resolved = resolveStudentStatus(student, date, mark);
    items.push({
      date,
      status: resolved.status,
      late_at: resolved.late_at,
      half_leave: resolved.half_leave,
      label: resolved.status.charAt(0).toUpperCase() + resolved.status.slice(1),
    });
  }

  return { ok: true as const, month, items };
}

export async function getAdminStudentAttendanceHistory(
  kv: KVNamespace,
  studentId: string,
  opts?: { from?: string; to?: string; limit?: number },
) {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };

  const klass = await getClass(kv, student.class_id);
  const division = await getDivision(kv, student.division_id);
  const to = opts?.to ?? new Date().toISOString().slice(0, 10);
  const limit = Math.min(Math.max(opts?.limit ?? 30, 1), 90);
  const from = opts?.from;

  const items: Array<{
    date: string;
    status: AttendanceStatus;
    late_at: string | null;
    half_leave: DayHalf | null;
    last_changed_by: StoredMark['changed_by'] | null;
    editable: boolean;
  }> = [];

  const cursor = new Date(`${to}T12:00:00.000Z`);
  const fromBound = from ? new Date(`${from}T12:00:00.000Z`) : null;

  const window = Array.from({ length: limit }, (_, i) => new Date(cursor.getTime() - i * 86_400_000))
    .filter((d) => !fromBound || d >= fromBound)
    .map((d) => d.toISOString().slice(0, 10));
  await Promise.all(window.map((date) => getMark(kv, placementOn(student, date).division_id, date, studentId)));

  while (items.length < limit) {
    const date = cursor.toISOString().slice(0, 10);
    if (fromBound && cursor < fromBound) break;

    const mark = await getMark(kv, placementOn(student, date).division_id, date, studentId);
    const resolved = resolveStudentStatus(student, date, mark);
    items.push({
      date,
      status: resolved.status,
      late_at: resolved.late_at,
      half_leave: resolved.half_leave,
      last_changed_by: mark?.changed_by ?? null,
      editable: resolved.editable,
    });

    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!fromBound && items.length >= limit) break;
  }

  return {
    ok: true as const,
    history: {
      student: {
        student_id: student.id,
        display_name: student.name,
        admission_no: student.admission_no,
        division_id: student.division_id,
        class_name: klass?.name ?? '',
        division_name: division?.name ?? '',
      },
      from: from ?? items.at(-1)?.date ?? to,
      to,
      items,
    },
  };
}

export async function getAdminDivisionAttendanceRange(
  kv: KVNamespace,
  divisionId: string,
  opts?: { from?: string; to?: string; limit?: number },
) {
  const division = await getDivision(kv, divisionId);
  if (!division) return { ok: false as const, code: 'NOT_FOUND' as const };

  const klass = await getClass(kv, division.class_id);
  const to = opts?.to ?? new Date().toISOString().slice(0, 10);
  const limit = Math.min(Math.max(opts?.limit ?? 7, 1), 31);
  const from = opts?.from;

  const dates: string[] = [];
  const cursor = new Date(`${to}T12:00:00.000Z`);
  const fromBound = from ? new Date(`${from}T12:00:00.000Z`) : null;

  while (dates.length < limit) {
    const date = cursor.toISOString().slice(0, 10);
    if (fromBound && cursor < fromBound) break;
    dates.push(date);
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!fromBound && dates.length >= limit) break;
  }

  // Over the end of a school year both the old and the new children of the class are listed (F41).
  const roster = (await listAllStudents(kv)).filter((s) =>
    dates.some((date) => placementOn(s, date).division_id === divisionId),
  );

  const cells: Array<{
    date: string;
    student_id: string;
    status: AttendanceStatus;
    late_at: string | null;
    half_leave: DayHalf | null;
    last_changed_by: StoredMark['changed_by'] | null;
    editable: boolean;
  }> = [];

  const marked = new Set<string>();
  await Promise.all(
    dates.flatMap((date) =>
      roster.flatMap((s) => (placementOn(s, date).division_id === divisionId ? [getMark(kv, divisionId, date, s.id)] : [])),
    ),
  );
  for (const date of dates) {
    for (const student of roster) {
      const here = placementOn(student, date).division_id === divisionId;
      const mark = here ? await getMark(kv, divisionId, date, student.id) : null;
      if (mark) marked.add(student.id);
      const resolved = here
        ? resolveStudentStatus(student, date, mark)
        : { status: 'unmarked' as const, late_at: null, half_leave: null, editable: false };
      cells.push({
        date,
        student_id: student.id,
        status: resolved.status,
        late_at: resolved.late_at,
        half_leave: resolved.half_leave,
      last_changed_by: mark?.changed_by ?? null,
        editable: resolved.editable,
      });
    }
  }

  // A child who has left is shown only where the register has marks for them.
  const students = roster.filter((s) => s.status === 'active' || marked.has(s.id));
  const shown = new Set(students.map((s) => s.id));

  return {
    ok: true as const,
    range: {
      class_division: {
        division_id: divisionId,
        class_name: klass?.name ?? '',
        division_name: division.name,
      },
      from: from ?? dates.at(-1) ?? to,
      to,
      dates,
      students: students.map((student) => ({
        student_id: student.id,
        display_name: student.name,
      })),
      cells: cells.filter((cell) => shown.has(cell.student_id)),
    },
  };
}

export async function getAdminSchoolAttendanceRange(
  kv: KVNamespace,
  opts?: { from?: string; to?: string; limit?: number },
) {
  const classes = await listClassesWithDivisions(kv);
  const groups: Array<{
    division_id: string;
    class_name: string;
    division_name: string;
    students: Array<{ student_id: string; display_name: string }>;
    cells: Array<{
      date: string;
      student_id: string;
      status: AttendanceStatus;
      late_at: string | null;
      half_leave: DayHalf | null;
      last_changed_by: StoredMark['changed_by'] | null;
      editable: boolean;
    }>;
  }> = [];

  let from: string | undefined;
  let to: string | undefined;
  let dates: string[] = [];

  const ranges = new Map(
    await Promise.all(
      classes.flatMap((k) => k.divisions).map(async (d) => [d.id, await getAdminDivisionAttendanceRange(kv, d.id, opts)] as const),
    ),
  );
  for (const klass of classes) {
    for (const division of klass.divisions) {
      const result = ranges.get(division.id)!;
      if (!result.ok) continue;
      if (dates.length === 0) {
        from = result.range.from;
        to = result.range.to;
        dates = result.range.dates;
      }
      groups.push({
        division_id: division.id,
        class_name: klass.name,
        division_name: division.name,
        students: result.range.students,
        cells: result.range.cells,
      });
    }
  }

  groups.sort((a, b) =>
    a.class_name === b.class_name
      ? a.division_name.localeCompare(b.division_name)
      : a.class_name.localeCompare(b.class_name),
  );

  const resolvedTo = to ?? new Date().toISOString().slice(0, 10);
  return {
    ok: true as const,
    school_range: {
      from: from ?? dates.at(-1) ?? resolvedTo,
      to: resolvedTo,
      dates,
      groups,
    },
  };
}

export type AttendanceCorrectionRow = {
  student_id: string;
  date: string;
  previous_status: AttendanceStatus;
  status: 'leave';
};

export function eachInclusiveIsoDate(start: string, end: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${start}T12:00:00.000Z`);
  const last = new Date(`${end}T12:00:00.000Z`);
  while (cursor <= last) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export async function syncLeaveApprovalToAttendance(
  kv: KVNamespace,
  input: {
    student_id: string;
    start_date: string;
    end_date: string;
    actor_user_id: string;
    changed_by: 'class_teacher' | 'admin';
    audit_action: string;
  },
) {
  const student = await getStudent(kv, input.student_id);
  if (!student) return { ok: false as const, code: 'NOT_FOUND' as const };

  const corrections: AttendanceCorrectionRow[] = [];
  const now = new Date().toISOString();

  await Promise.all(
    [...eachInclusiveIsoDate(input.start_date, input.end_date)].map((date) =>
      getMark(kv, placementOn(student, date).division_id, date, student.id),
    ),
  );
  for (const date of eachInclusiveIsoDate(input.start_date, input.end_date)) {
    if (isBeforeAdmission(student, date)) continue;

    const { division_id } = placementOn(student, date);
    const previous = await getMark(kv, division_id, date, student.id);
    const previousStatus: AttendanceStatus = previous?.status ?? 'unmarked';

    const stored: StoredMark = {
      student_id: student.id,
      division_id,
      date,
      status: 'leave',
      updated_at: now,
      updated_by_user_id: input.actor_user_id,
      changed_by: input.changed_by,
    };
    await putMark(kv, stored);

    await appendAuditEvent(kv, {
      actorUserId: input.actor_user_id,
      action: input.audit_action,
      meta: {
        student_id: student.id,
        date,
        previous_status: previousStatus,
        status: 'leave',
      },
    });

    if (previousStatus !== 'leave') {
      corrections.push({
        student_id: student.id,
        date,
        previous_status: previousStatus,
        status: 'leave',
      });
      enqueueRenotify(kv, student.id, date);
    }
  }

  return { ok: true as const, corrections };
}

/**
 * F49 — half a day of leave is noted on the day and leaves its status alone: the child is expected
 * for the other half. Leave for both halves of a day is a whole day.
 */
export async function syncHalfLeaveToAttendance(
  kv: KVNamespace,
  input: {
    student_id: string;
    date: string;
    half: DayHalf;
    actor_user_id: string;
    changed_by: 'class_teacher' | 'admin';
    audit_action: string;
  },
): Promise<AttendanceCorrectionRow[]> {
  const { student_id, date, half, actor_user_id, changed_by, audit_action } = input;
  const student = await getStudent(kv, student_id);
  if (!student || isBeforeAdmission(student, date)) return [];
  const { division_id } = placementOn(student, date);
  const previous = await getMark(kv, division_id, date, student_id);
  if (previous?.status === 'leave') return [];
  if (previous?.half_leave && previous.half_leave !== half) {
    const whole = await syncLeaveApprovalToAttendance(kv, {
      student_id, start_date: date, end_date: date, actor_user_id, changed_by, audit_action,
    });
    return whole.ok ? whole.corrections : [];
  }
  await putMark(kv, {
    ...(previous ?? { student_id, division_id, date, status: 'unmarked' }),
    half_leave: half,
    updated_at: new Date().toISOString(),
    updated_by_user_id: actor_user_id,
    changed_by,
  });
  await appendAuditEvent(kv, {
    actorUserId: actor_user_id,
    action: audit_action,
    meta: { student_id, date, previous_status: previous?.status ?? 'unmarked', half_leave: half },
  });
  return [];
}

/** F41 — approved leave is marked ahead; those days go with the child to the new class. */
export async function moveMarks(
  kv: KVNamespace,
  studentId: string,
  fromDivision: string,
  toDivision: string,
  dates: string[],
): Promise<void> {
  if (fromDivision === toDivision) return;
  for (const date of dates) {
    const mark = await getMark(kv, fromDivision, date, studentId);
    if (!mark) continue;
    await putMark(kv, { ...mark, division_id: toDivision });
    await kv.delete(markKey(fromDivision, date, studentId));
  }
}

/** Whether a class teacher saved the attendance of any of these classes on any of these days. */
export async function anyRegister(kv: KVNamespace, divisionIds: string[], dates: string[]): Promise<boolean> {
  const found = await Promise.all(
    divisionIds.flatMap((divisionId) => dates.map((date) => getDayMeta(kv, divisionId, date))),
  );
  return found.some(Boolean);
}

/** F31 — deletes a child's queued absence notices. The register itself is kept. */
export async function eraseStudentNotifications(
  kv: KVNamespace,
  studentId: string,
  budget: OpBudget,
): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  const page = await kv.list({ prefix: `attendance:notify:${studentId}:` });
  const { done, complete } = await deleteRecords(
    kv,
    page.keys.map((k) => k.name),
    (key) => key,
    budget,
  );
  return { deleted: done.length, complete: complete && page.list_complete };
}
