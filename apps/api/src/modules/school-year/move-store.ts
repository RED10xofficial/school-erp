/**
 * F41 — moves the school to a new year. The office fills in a plan (a draft that changes nothing),
 * sees what it would do, and starts it. The children then move in small batches, because one
 * request can only make a limited number of KV operations; the page asks for batch after batch and
 * can go on after an interruption. For a few days the whole move can be undone.
 */
import { addDays } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import {
  calendarSchoolYear,
  movedSchoolYear,
  nextSchoolYear,
  previousSchoolYear,
  setMovedSchoolYear,
} from '../../lib/school-year';
import { anyRegister, eachInclusiveIsoDate, moveMarks } from '../attendance/attendance-store';
import { activeEnrolment } from '../bus/bus-store';
import { listStudentDues, remainingPaise, schoolNow, todayIst } from '../fees/fees-store';
import { listLeaveApplicationsForStudent } from '../leave/leave-store';
import { setDocumentsOfLeaver } from '../documents/document-store';
import { dropAllPeople } from '../pickup/collector-store';
import {
  assignmentActiveOn,
  getStudent,
  isoDay,
  linksForStudent,
  listAllStudents,
  listClassesWithDivisions,
  listClassTeachers,
  listSubjects,
  listTeachers,
  listTeachingAssignments,
  putStudent,
  putStudentLink,
  writeClassTeachers,
  writeTeachingAssignments,
  type ClassTeacherRecord,
  type LinkStatus,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import type { Placement } from '../roster/placements';

/** Children per request: a leaving child takes about ten KV operations. */
export const BATCH = 40;
export const UNDO_DAYS = 7;
const UNDO_TTL_S = 60 * 24 * 60 * 60;
const KEY = 'school-year:plan';
const undoKey = (moveId: string, studentId: string) => `school-year:undo:${moveId}:${studentId}`;

/** A division, or `leave` when the children leave the school. The own division means: they stay. */
export type Target = string;
export const LEAVE = 'leave';

export type Choices = {
  classes: Record<string, Target>;
  /** Children who do something else than their class. */
  students: Record<string, Target>;
  /** Only what changes. Null: nobody. */
  class_teachers: Record<string, string | null>;
  /** By teaching assignment, only what changes. Null: the subject is no longer taught by anyone. */
  subject_teachers: Record<string, string | null>;
};

type Move = { student_id: string; from: Placement; class_label: string; to: Placement | null };
type TeacherChanges = {
  class_before: ClassTeacherRecord[];
  class_after: ClassTeacherRecord[];
  subject_before: TeachingAssignmentRecord[];
  subject_after: TeachingAssignmentRecord[];
};
type Run = {
  id: string;
  started_at: string;
  finished_at: string | null;
  /** The last day in the old classes. */
  last_day: string;
  moved_before: string | null;
  moves: Move[];
  staying: number;
  /** Children handled so far, in this direction. */
  next: number;
  teachers: TeacherChanges;
};
type Plan = { to_year: string; status: 'draft' | 'moving' | 'done' | 'undoing'; choices: Choices; run: Run | null };

const EMPTY: Choices = { classes: {}, students: {}, class_teachers: {}, subject_teachers: {} };

async function readPlan(kv: KVNamespace): Promise<Plan | null> {
  // Skips the per-request cache, so work that waited for the lock sees the latest plan.
  const raw = await kv.get(KEY, { type: 'text' });
  return raw ? (JSON.parse(raw) as Plan) : null;
}
const writePlan = (kv: KVNamespace, plan: Plan) => kv.put(KEY, JSON.stringify(plan));

/** The last day on which a finished move can be undone. */
const undoUntil = (run: Run) => addDays(run.finished_at!.slice(0, 10), UNDO_DAYS);
const canUndo = (plan: Plan) => plan.status === 'done' && plan.run?.finished_at != null && todayIst() <= undoUntil(plan.run);

/** In June, July and August a school that has not moved yet is late for the year that just began. */
async function targetYear(kv: KVNamespace): Promise<string> {
  const moved = await movedSchoolYear(kv);
  if (moved) return nextSchoolYear(moved);
  const month = todayIst().slice(5, 7);
  return month >= '06' && month <= '08' ? calendarSchoolYear() : nextSchoolYear(calendarSchoolYear());
}

/** The draft or running plan, an earlier one while it can be undone, or an empty draft. */
async function currentPlan(kv: KVNamespace): Promise<Plan> {
  const plan = await readPlan(kv);
  if (plan && (plan.status !== 'done' || canUndo(plan))) return plan;
  return { to_year: await targetYear(kv), status: 'draft', choices: EMPTY, run: null };
}

// --- The school as it is ---

type Division = Placement & { label: string; grade: number | null; name: string; special: boolean };

const gradeOf = (klass: { grade: string; name: string }) => {
  const digits = /\d+/.exec(klass.grade ?? '') ?? /\d+/.exec(klass.name);
  return digits ? Number(digits[0]) : null;
};

async function divisionsOf(kv: KVNamespace): Promise<Division[]> {
  return (await listClassesWithDivisions(kv))
    .flatMap((k) =>
      k.divisions.map((d) => ({
        class_id: k.id,
        division_id: d.id,
        name: d.name,
        label: `${k.name} ${d.name}`.trim(),
        grade: gradeOf(k),
        special: k.kind === 'special',
      })),
    )
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
}

/** The next class with the same division name. Null when the office has to choose. */
function suggestion(from: Division, all: Division[]): Target | null {
  if (from.special) return from.division_id;
  if (from.grade === null) return null;
  // "Class 9" entered with grade 7: one of them is wrong, so the office has to choose.
  const inName = /\d+/.exec(from.label)?.[0];
  if (inName && Number(inName) !== from.grade) return null;
  const up = all.filter((d) => !d.special && d.grade === from.grade! + 1 && d.name.toLowerCase() === from.name.toLowerCase());
  return up.length === 1 ? up[0]!.division_id : null;
}

const activeStudents = async (kv: KVNamespace) => (await listAllStudents(kv)).filter((s) => s.status === 'active');
const activeTeaching = async (kv: KVNamespace) =>
  (await listTeachingAssignments(kv)).filter((a) => assignmentActiveOn(a, isoDay()));

export async function schoolYearView(kv: KVNamespace) {
  const plan = await currentPlan(kv);
  const { status, run, to_year } = plan;
  const base = {
    from_year: previousSchoolYear(to_year),
    to_year,
    status,
    progress: status === 'moving' || status === 'undoing' ? { done: run!.next, total: run!.moves.length } : null,
    finished:
      status === 'done'
        ? { at: run!.finished_at!, undo_until: undoUntil(run!), ...countsOf(run!.moves, run!.staying) }
        : null,
  };
  if (status !== 'draft') return { ...base, choices: null, divisions: [], students: [], teachers: [], teaching: [] };

  const [divisions, students, teachers, classTeachers, teaching, subjects] = await Promise.all([
    divisionsOf(kv),
    activeStudents(kv),
    listTeachers(kv),
    listClassTeachers(kv),
    activeTeaching(kv),
    listSubjects(kv),
  ]);
  const saved = (await readPlan(kv))?.status === 'draft';
  const suggested = Object.fromEntries(
    divisions.flatMap((d) => {
      const target = suggestion(d, divisions);
      return target ? [[d.division_id, target]] : [];
    }),
  );
  return {
    ...base,
    saved,
    choices: { ...plan.choices, classes: { ...suggested, ...plan.choices.classes } },
    divisions: divisions.map((d) => ({
      id: d.division_id,
      label: d.label,
      class_teacher_id: classTeachers.find((c) => c.division_id === d.division_id)?.teacher_id ?? null,
    })),
    students: students
      .map((s) => ({ id: s.id, name: s.name, admission_no: s.admission_no, division_id: s.division_id }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    teachers: teachers
      .filter((t) => t.status === 'active')
      .map((t) => ({ id: t.id, name: t.display_name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    teaching: teaching.map((a) => ({
      id: a.id,
      division_id: a.division_id,
      subject_name: subjects.find((s) => s.id === a.subject_id)?.name ?? '',
      teacher_id: a.teacher_id,
    })),
  };
}

type Fail<C extends string> = { ok: false; code: C };

export async function saveChoices(kv: KVNamespace, toYear: string, choices: Choices): Promise<{ ok: true } | Fail<'CLOSED'>> {
  return withKeyLock(KEY, async () => {
    const plan = await currentPlan(kv);
    if (plan.status !== 'draft' || plan.to_year !== toYear) return { ok: false as const, code: 'CLOSED' as const };
    await writePlan(kv, { ...plan, choices });
    return { ok: true as const };
  });
}

// --- What the plan would do ---

const countsOf = (moves: Move[], staying: number) => {
  const leaving = moves.filter((m) => m.to === null).length;
  return { moving: moves.length - leaving, leaving, staying };
};

type Problem = { code: 'NO_CHOICE' | 'CLASS_GONE' | 'TEACHER_GONE' | 'TWO_CLASSES'; names: string[] };

async function resolve(kv: KVNamespace, choices: Choices) {
  const [divisions, students, teachers, classTeachers, teaching] = await Promise.all([
    divisionsOf(kv),
    activeStudents(kv),
    listTeachers(kv),
    listClassTeachers(kv),
    activeTeaching(kv),
  ]);
  const byId = new Map(divisions.map((d) => [d.division_id, d]));
  const problems: Problem[] = [];
  const problem = (code: Problem['code'], names: Iterable<string>) => {
    const unique = [...new Set(names)];
    if (unique.length > 0) problems.push({ code, names: unique });
  };

  const moves: Move[] = [];
  const after = new Map<string, number>();
  const noChoice: string[] = [];
  const gone: string[] = [];
  let staying = 0;
  for (const s of students) {
    const target = choices.students[s.id] ?? choices.classes[s.division_id];
    const label = byId.get(s.division_id)?.label ?? '';
    const from = { class_id: s.class_id, division_id: s.division_id };
    const to = target ? byId.get(target) : undefined;
    if (!target) noChoice.push(label);
    else if (target === LEAVE) moves.push({ student_id: s.id, from, class_label: label, to: null });
    else if (!to) gone.push(label);
    else {
      after.set(target, (after.get(target) ?? 0) + 1);
      if (target === s.division_id) staying += 1;
      else moves.push({ student_id: s.id, from, class_label: label, to: { class_id: to.class_id, division_id: target } });
    }
  }
  problem('NO_CHOICE', noChoice);
  problem('CLASS_GONE', gone);

  // Teachers: rows that change, before and after.
  const usable = new Map(teachers.filter((t) => t.status === 'active').map((t) => [t.id, t.display_name]));
  const newId = (kind: string) => `${kind}_${crypto.randomUUID().slice(0, 8)}`;
  const chosen = [...Object.values(choices.class_teachers), ...Object.values(choices.subject_teachers)];
  const goneTeachers = chosen.filter((id): id is string => id !== null && !usable.has(id));
  problem('TEACHER_GONE', goneTeachers.map((id) => teachers.find((t) => t.id === id)?.display_name ?? '?'));

  const changes: TeacherChanges = { class_before: [], class_after: [], subject_before: [], subject_after: [] };
  for (const [division_id, teacher_id] of Object.entries(choices.class_teachers)) {
    const division = byId.get(division_id);
    const rows = classTeachers.filter((c) => c.division_id === division_id);
    if (!division || (rows[0]?.teacher_id ?? null) === teacher_id) continue;
    changes.class_before.push(...rows);
    if (teacher_id) changes.class_after.push({ id: newId('ct'), teacher_id, class_id: division.class_id, division_id });
  }
  const finalClassTeachers = [...classTeachers.filter((c) => !changes.class_before.includes(c)), ...changes.class_after];
  // Only what this plan causes: a teacher who already had two classes does not stop it.
  const twice = changes.class_after.filter((c) =>
    finalClassTeachers.some((d) => d.teacher_id === c.teacher_id && d.division_id !== c.division_id),
  );
  problem('TWO_CLASSES', twice.map((c) => usable.get(c.teacher_id) ?? '').filter(Boolean));

  for (const row of teaching) {
    const teacher_id = choices.subject_teachers[row.id];
    if (teacher_id === undefined || teacher_id === row.teacher_id) continue;
    changes.subject_before.push(row);
  }
  const kept = teaching.filter((a) => !changes.subject_before.includes(a));
  for (const row of changes.subject_before) {
    const teacher_id = choices.subject_teachers[row.id];
    const same = (a: TeachingAssignmentRecord) =>
      a.teacher_id === teacher_id && a.division_id === row.division_id && a.subject_id === row.subject_id;
    if (!teacher_id || kept.some(same) || changes.subject_after.some(same)) continue;
    changes.subject_after.push({ ...row, id: newId('ta'), teacher_id, starts_on: todayIst(), ends_on: null });
  }

  const now = new Map<string, number>();
  for (const s of students) now.set(s.division_id, (now.get(s.division_id) ?? 0) + 1);
  return {
    problems,
    moves,
    staying,
    changes,
    students: new Map(students.map((s) => [s.id, s])),
    classes: divisions.map((d) => ({
      label: d.label,
      now: now.get(d.division_id) ?? 0,
      after: after.get(d.division_id) ?? 0,
    })),
  };
}

/** Everything the office should know before it starts. Changes nothing. */
export async function previewMove(kv: KVNamespace) {
  const plan = await currentPlan(kv);
  if (plan.status !== 'draft') return { ok: false as const, code: 'CLOSED' as const };
  const result = await resolve(kv, plan.choices);
  const { class_before, class_after, subject_before } = result.changes;
  const classTeachers = new Set([...class_before, ...class_after].map((c) => c.division_id));
  return {
    ok: true as const,
    preview: {
      ...countsOf(result.moves, result.staying),
      teacher_changes: classTeachers.size + subject_before.length,
      problems: result.problems,
      classes: result.classes,
    },
  };
}

/**
 * What the leaving children still have with the school, some children at a time: each takes several
 * KV operations. `next` is null at the end.
 */
export async function leavingLooseEnds(kv: KVNamespace, from: number) {
  const plan = await currentPlan(kv);
  if (plan.status !== 'draft') return { ok: false as const, code: 'CLOSED' as const };
  const { moves, students } = await resolve(kv, plan.choices);
  const leaving = moves.filter((m) => m.to === null);
  const rows = await Promise.all(
    leaving.slice(from, from + BATCH).map(async ({ student_id }) => {
      const [dues, seat] = await Promise.all([listStudentDues(kv, student_id), activeEnrolment(kv, student_id)]);
      return {
        student_id,
        name: students.get(student_id)!.name,
        unpaid_paise: dues.reduce((sum, due) => sum + remainingPaise(due), 0),
        bus: seat !== null,
      };
    }),
  );
  return {
    ok: true as const,
    data: rows.filter((r) => r.unpaid_paise > 0 || r.bus),
    next: from + BATCH < leaving.length ? from + BATCH : null,
  };
}

export type Counts = { moving: number; leaving: number; staying: number };

/** Starts the move. `expected` is what the office saw: anything else must be looked at first. */
export async function startMove(
  kv: KVNamespace,
  expected: Counts,
): Promise<{ ok: true; counts: Counts } | Fail<'CLOSED' | 'PROBLEMS' | 'CHANGED'>> {
  return withKeyLock(KEY, async () => {
    const plan = await currentPlan(kv);
    if (plan.status !== 'draft') return { ok: false as const, code: 'CLOSED' as const };
    const result = await resolve(kv, plan.choices);
    if (result.problems.length > 0) return { ok: false as const, code: 'PROBLEMS' as const };
    const counts = countsOf(result.moves, result.staying);
    if ((Object.keys(counts) as (keyof Counts)[]).some((k) => counts[k] !== expected[k])) {
      return { ok: false as const, code: 'CHANGED' as const };
    }
    const today = todayIst();
    const divisions = (await divisionsOf(kv)).map((d) => d.division_id);
    const run: Run = {
      id: `sym_${crypto.randomUUID().slice(0, 12)}`,
      started_at: schoolNow().toISOString(),
      finished_at: null,
      // When today's attendance is already taken, today still belongs to the old classes.
      last_day: (await anyRegister(kv, divisions, [today])) ? today : addDays(today, -1),
      moved_before: await movedSchoolYear(kv),
      moves: result.moves,
      staying: result.staying,
      next: 0,
      teachers: result.changes,
    };
    await writePlan(kv, { ...plan, status: 'moving', run });
    return { ok: true as const, counts };
  });
}

// --- Moving one child, and back ---

type Before = {
  student: Pick<StudentRecord, 'class_id' | 'division_id' | 'status' | 'frozen'>;
  links: { id: string; status: LinkStatus }[];
};

/** Days of approved leave after the last day in the old class; they are marked already. */
async function leaveDaysAfter(kv: KVNamespace, studentId: string, lastDay: string): Promise<string[]> {
  const { data } = await listLeaveApplicationsForStudent(kv, studentId);
  return data
    .filter((app) => app.status === 'approved' && app.end_date > lastDay)
    .flatMap((app) => eachInclusiveIsoDate(app.start_date > lastDay ? app.start_date : addDays(lastDay, 1), app.end_date));
}

const movedBy = (student: StudentRecord, run: Run) => student.past_classes?.at(-1)?.move_id === run.id;

/** Safe to repeat: a child that has moved already is left alone. */
async function moveOne(kv: KVNamespace, plan: Plan, move: Move): Promise<void> {
  const run = plan.run!;
  const student = await getStudent(kv, move.student_id);
  if (!student || student.status !== 'active' || movedBy(student, run)) return;
  // Somebody changed the class since the start.
  if (student.division_id !== move.from.division_id) return;
  const links = move.to ? [] : (await linksForStudent(kv, student.id)).filter((l) => l.status !== 'revoked');
  const { class_id, division_id, status, frozen } = student;
  const before: Before = {
    student: { class_id, division_id, status, frozen },
    links: links.map((l) => ({ id: l.id, status: l.status })),
  };
  await kv.put(undoKey(run.id, student.id), JSON.stringify(before), { expirationTtl: UNDO_TTL_S });
  if (move.to) {
    const days = await leaveDaysAfter(kv, student.id, run.last_day);
    await moveMarks(kv, student.id, move.from.division_id, move.to.division_id, days);
  }
  // Frozen, not revoked: a family that has left can still ask for its data to be erased (F30).
  for (const link of links) await putStudentLink(kv, { ...link, status: 'frozen' });
  // Photos of people who may collect the child (F53) go now; undoing the move does not bring them back.
  if (!move.to) await dropAllPeople(kv, student.id);
  // Documents (F57) go after 90 days, unless the move is undone.
  if (!move.to) await setDocumentsOfLeaver(kv, student.id, true);
  await putStudent(kv, {
    ...student,
    ...(move.to ?? { status: 'inactive', frozen: true }),
    past_classes: [
      ...(student.past_classes ?? []),
      {
        ...move.from,
        class_label: move.class_label,
        school_year: previousSchoolYear(plan.to_year),
        until: run.last_day,
        move_id: run.id,
      },
    ],
  });
}

async function moveBack(kv: KVNamespace, plan: Plan, move: Move): Promise<void> {
  const run = plan.run!;
  const student = await getStudent(kv, move.student_id);
  if (!student || !movedBy(student, run)) return;
  const raw = await kv.get(undoKey(run.id, student.id));
  if (!raw) return;
  const before = JSON.parse(raw) as Before;
  if (move.to) {
    const days = await leaveDaysAfter(kv, student.id, run.last_day);
    await moveMarks(kv, student.id, move.to.division_id, move.from.division_id, days);
  }
  // A child the office took back by hand keeps the guardians chosen then.
  const left = move.to === null && student.status === 'inactive';
  if (left) {
    const links = await linksForStudent(kv, student.id);
    for (const link of links) {
      const was = before.links.find((l) => l.id === link.id);
      if (was && link.status === 'frozen') await putStudentLink(kv, { ...link, status: was.status });
    }
  }
  await putStudent(kv, {
    ...student,
    class_id: before.student.class_id,
    division_id: before.student.division_id,
    ...(left ? { status: before.student.status, frozen: before.student.frozen } : {}),
    past_classes: student.past_classes!.slice(0, -1),
  });
  if (!move.to) await setDocumentsOfLeaver(kv, student.id, false);
  await kv.delete(undoKey(run.id, student.id));
}

async function changeTeachers(kv: KVNamespace, { class_before, class_after, subject_before, subject_after }: TeacherChanges) {
  await writeClassTeachers(kv, class_after, class_before.map((r) => r.id));
  const yesterday = isoDay(-1);
  await writeTeachingAssignments(kv, [...subject_before.map((r) => ({ ...r, ends_on: yesterday })), ...subject_after]);
}

async function restoreTeachers(kv: KVNamespace, { class_before, class_after, subject_before, subject_after }: TeacherChanges) {
  await writeClassTeachers(kv, class_before, class_after.map((r) => r.id));
  const yesterday = isoDay(-1);
  // Ended, not deleted, so nothing entered in the meantime loses its assignment.
  await writeTeachingAssignments(kv, [...subject_before, ...subject_after.map((r) => ({ ...r, ends_on: yesterday }))]);
}

/** Does the next batch, forwards or back. The page calls it until the status is no longer running. */
export async function continueMove(
  kv: KVNamespace,
): Promise<{ ok: true; status: Plan['status']; done: number; total: number } | Fail<'CLOSED'>> {
  return withKeyLock(KEY, async () => {
    const plan = await readPlan(kv);
    if (!plan?.run || (plan.status !== 'moving' && plan.status !== 'undoing')) {
      return { ok: false as const, code: 'CLOSED' as const };
    }
    const back = plan.status === 'undoing';
    const { run } = plan;
    const batch = run.moves.slice(run.next, run.next + BATCH);
    for (let i = 0; i < batch.length; i += 5) {
      await Promise.all(batch.slice(i, i + 5).map((move) => (back ? moveBack : moveOne)(kv, plan, move)));
    }
    const next = run.next + batch.length;
    let result: Plan = { ...plan, run: { ...run, next } };
    if (next >= run.moves.length) {
      if (back) {
        await restoreTeachers(kv, run.teachers);
        await setMovedSchoolYear(kv, run.moved_before);
        // The choices stay, so the office can correct them.
        result = { ...plan, status: 'draft', run: null };
      } else {
        await changeTeachers(kv, run.teachers);
        await setMovedSchoolYear(kv, plan.to_year);
        result = { ...plan, status: 'done', run: { ...run, next, finished_at: schoolNow().toISOString() } };
      }
    }
    await writePlan(kv, result);
    return { ok: true as const, status: result.status, done: next, total: run.moves.length };
  });
}

/** Starts going back. Not once the new classes have attendance, which would lose its children. */
export async function startUndo(
  kv: KVNamespace,
): Promise<{ ok: true } | Fail<'CLOSED' | 'ATTENDANCE_TAKEN'>> {
  return withKeyLock(KEY, async () => {
    const plan = await readPlan(kv);
    if (!plan?.run || !canUndo(plan)) return { ok: false as const, code: 'CLOSED' as const };
    const first = addDays(plan.run.last_day, 1);
    const today = todayIst();
    const divisions = (await divisionsOf(kv)).map((d) => d.division_id);
    if (first <= today && (await anyRegister(kv, divisions, eachInclusiveIsoDate(first, today)))) {
      return { ok: false as const, code: 'ATTENDANCE_TAKEN' as const };
    }
    await writePlan(kv, { ...plan, status: 'undoing', run: { ...plan.run, next: 0 } });
    return { ok: true as const };
  });
}
