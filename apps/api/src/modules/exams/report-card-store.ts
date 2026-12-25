/**
 * F37 — report cards for one exam and one class. The office prepares them from the published marks
 * and the attendance; the principal approves the whole class, and only then can parents open them.
 *
 * A card is a copy: a mark corrected later does not change it. The office takes the class back and
 * prepares it again for that.
 */
import { withKeyLock } from '../../lib/key-lock';
import { countDivision, type AttendanceCount } from '../attendance/low-attendance';
import { findUserById } from '../auth/user-store';
import { currentSchoolYear, getDefinedExam, listDefinedExams } from '../marks/defined-exam-store';
import { getMarksEntryForScope } from '../marks/marks-entry-keys';
import {
  getClass,
  getDivision,
  getSubject,
  linkedContactStudentView,
  listAdmins,
  listClassesWithDivisions,
  listStudentsInDivisionForYear,
  listTeachingAssignments,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import { childGrades, gradeSettings } from './other-grades-store';

export const MAX_MARK = 100;
/** Children read together, to stay within the requests a Worker may have open. */
const CHUNK = 5;

export type ReportCard = {
  student_id: string;
  student_name: string;
  admission_no: string;
  class_label: string;
  exam_id: string;
  exam_name: string;
  school_year: string;
  /** `score` null: no published mark, for example an absent child. It is left out of the total. */
  subjects: { subject_id: string; subject_name: string; score: number | null; remark: string }[];
  total: number;
  out_of: number;
  /** One decimal; null when there is no mark at all. */
  percent: number | null;
  /** Null for an exam of an earlier school year, whose days are no longer counted. */
  attendance: AttendanceCount | null;
  /** F54 — grades beyond exams; null: not graded. Missing on cards made before, or without any grade. */
  grades?: { area_id: string; name: string; grade: string | null }[];
};

type CardSet = {
  exam_id: string;
  division_id: string;
  status: 'draft' | 'approved';
  student_ids: string[];
  /** Children with a subject without a mark. */
  incomplete: number;
  prepared_at: string;
  approved_at: string | null;
  approved_by_name: string;
};

export type ReportSettings = { school_name: string; address: string; principal_user_id: string | null };

const SETTINGS = 'report-card:settings';
const setKey = (examId: string, divisionId: string) => `report-card:set:${examId}:${divisionId}`;
const cardKey = (studentId: string, examId: string, divisionId: string) =>
  `report-card:card:${studentId}:${examId}:${divisionId}`;

type Fail<C extends string> = { ok: false; code: C };

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function inChunks<A, B>(items: A[], run: (item: A) => Promise<B>): Promise<B[]> {
  const out: B[] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(...(await Promise.all(items.slice(i, i + CHUNK).map(run))));
  return out;
}

// --- Settings ---

/** The school's name and address, printed on report cards and certificates. */
export const schoolHeader = (kv: KVNamespace) => readSettings(kv);

const readSettings = async (kv: KVNamespace) =>
  (await getJson<ReportSettings>(kv, SETTINGS)) ?? { school_name: '', address: '', principal_user_id: null };

const activeAdmins = async (kv: KVNamespace) => (await listAdmins(kv)).filter((a) => a.status === 'active');

/** The principal's account, or null when none is chosen or it was switched off. */
async function principalOf(kv: KVNamespace, settings: ReportSettings) {
  return (await activeAdmins(kv)).find((a) => a.user_id === settings.principal_user_id) ?? null;
}

/** F46 — the user id of the principal's account, or null. */
export const principalUserId = async (kv: KVNamespace): Promise<string | null> =>
  (await principalOf(kv, await readSettings(kv)))?.user_id ?? null;

export async function reportSettings(kv: KVNamespace, userId: string) {
  const settings = await readSettings(kv);
  const [admins, principal] = await Promise.all([activeAdmins(kv), principalOf(kv, settings)]);
  return {
    school_name: settings.school_name,
    address: settings.address,
    principal_user_id: principal?.user_id ?? null,
    accounts: admins.map((a) => ({ user_id: a.user_id, name: a.display_name, email: a.email })),
    is_principal: principal?.user_id === userId,
  };
}

/** Once there is a principal, only they can pass the role on. */
export async function saveReportSettings(
  kv: KVNamespace,
  userId: string,
  input: ReportSettings,
): Promise<{ ok: true } | Fail<'BAD_PRINCIPAL' | 'NOT_PRINCIPAL'>> {
  return withKeyLock(SETTINGS, async () => {
    const current = await principalOf(kv, await readSettings(kv));
    const changes = (current?.user_id ?? null) !== input.principal_user_id;
    if (changes && current && current.user_id !== userId) return { ok: false as const, code: 'NOT_PRINCIPAL' as const };
    if (input.principal_user_id !== null && !(await principalOf(kv, input))) {
      return { ok: false as const, code: 'BAD_PRINCIPAL' as const };
    }
    await kv.put(SETTINGS, JSON.stringify(input));
    return { ok: true as const };
  });
}

// --- Office ---

const label = (className?: string, divisionName?: string) => `${className ?? ''} ${divisionName ?? ''}`.trim();

export async function adminReportClasses(kv: KVNamespace, examId: string) {
  if (!(await getDefinedExam(kv, examId))) return null;
  const divisions = (await listClassesWithDivisions(kv)).flatMap((k) =>
    k.divisions.map((d) => ({ division_id: d.id, class_label: label(k.name, d.name) })),
  );
  return inChunks(divisions, async (division) => {
    const set = await getJson<CardSet>(kv, setKey(examId, division.division_id));
    return {
      ...division,
      status: set?.status ?? ('none' as const),
      cards: set?.student_ids.length ?? 0,
      incomplete: set?.incomplete ?? 0,
      prepared_at: set?.prepared_at ?? null,
      approved_at: set?.approved_at ?? null,
    };
  });
}

export const reportCardStatus = async (kv: KVNamespace, examId: string, divisionId: string) =>
  (await getJson<CardSet>(kv, setKey(examId, divisionId)))?.status ?? ('none' as const);

async function readCards(kv: KVNamespace, set: CardSet): Promise<ReportCard[]> {
  const cards = await inChunks(set.student_ids, (id) =>
    getJson<ReportCard>(kv, cardKey(id, set.exam_id, set.division_id)),
  );
  return cards.filter((c): c is ReportCard => c !== null);
}

export async function adminReportCards(kv: KVNamespace, examId: string, divisionId: string) {
  const [exam, division, set] = await Promise.all([
    getDefinedExam(kv, examId),
    getDivision(kv, divisionId),
    getJson<CardSet>(kv, setKey(examId, divisionId)),
  ]);
  if (!exam || !division) return null;
  const klass = await getClass(kv, division.class_id);
  return {
    exam_name: exam.name,
    class_label: label(klass?.name, division.name),
    status: set?.status ?? ('none' as const),
    prepared_at: set?.prepared_at ?? null,
    approved_at: set?.approved_at ?? null,
    approved_by_name: set?.approved_by_name ?? '',
    cards: set ? await readCards(kv, set) : [],
  };
}

type SubjectMarks = { subject_id: string; subject_name: string; assignments: TeachingAssignmentRecord[] };

/** After a handover the old teacher's marks still count, so ended assignments are looked at too. */
async function subjectsOf(kv: KVNamespace, divisionId: string): Promise<SubjectMarks[]> {
  const rows = (await listTeachingAssignments(kv)).filter((a) => a.division_id === divisionId);
  const ids = [...new Set(rows.map((a) => a.subject_id))];
  const subjects = await Promise.all(ids.map((id) => getSubject(kv, id)));
  return subjects
    .flatMap((s) =>
      s ? [{ subject_id: s.id, subject_name: s.name, assignments: rows.filter((a) => a.subject_id === s.id) }] : [],
    )
    .sort((a, b) => a.subject_name.localeCompare(b.subject_name));
}

async function publishedMark(kv: KVNamespace, subject: SubjectMarks, studentId: string, examId: string) {
  const entries = await Promise.all(
    subject.assignments.map((a) => getMarksEntryForScope(kv, a.id, studentId, examId)),
  );
  return (
    entries
      .filter((e) => e?.status === 'published')
      .sort((a, b) => b!.updated_at.localeCompare(a!.updated_at))[0] ?? null
  );
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Makes the cards of a class, or makes them again. Not possible once they are approved. */
export async function prepareReportCards(
  kv: KVNamespace,
  examId: string,
  divisionId: string,
): Promise<{ ok: true; cards: number } | Fail<'NOT_FOUND' | 'APPROVED' | 'NO_MARKS'>> {
  const [exam, division] = await Promise.all([getDefinedExam(kv, examId), getDivision(kv, divisionId)]);
  if (!exam || !division) return { ok: false, code: 'NOT_FOUND' };
  return withKeyLock(setKey(examId, divisionId), async () => {
    const before = await getJson<CardSet>(kv, setKey(examId, divisionId));
    if (before?.status === 'approved') return { ok: false as const, code: 'APPROVED' as const };
    const thisYear = exam.school_year === currentSchoolYear();
    const [klass, students, allSubjects, days] = await Promise.all([
      getClass(kv, division.class_id),
      listStudentsInDivisionForYear(kv, divisionId, exam.school_year),
      subjectsOf(kv, divisionId),
      thisYear ? countDivision(kv, divisionId) : null,
    ]);
    const marks = await inChunks(students, async (student: StudentRecord) =>
      Promise.all(allSubjects.map((subject) => publishedMark(kv, subject, student.id, examId))),
    );
    const settings = await gradeSettings(kv);
    const grades = await inChunks(students, (student) => childGrades(kv, settings, examId, student.id));
    const areas = settings.areas.filter((area) => grades.some((g) => g[area.id]));
    // A subject nobody has a mark in was not part of this exam.
    const used = allSubjects.map((_, i) => marks.some((row) => row[i]));
    if (!used.some(Boolean)) return { ok: false as const, code: 'NO_MARKS' as const };

    const cards = students
      .map((student, n): ReportCard => {
        const subjects = allSubjects.flatMap(({ subject_id, subject_name }, i) =>
          used[i]
            ? [{ subject_id, subject_name, score: marks[n]![i]?.score ?? null, remark: marks[n]![i]?.feedback ?? '' }]
            : [],
        );
        const scores = subjects.flatMap((s) => (s.score === null ? [] : [s.score]));
        const total = round1(scores.reduce((sum, s) => sum + s, 0));
        const count = days?.get(student.id);
        return {
          student_id: student.id,
          student_name: student.name,
          admission_no: student.admission_no,
          class_label: label(klass?.name, division.name),
          exam_id: examId,
          exam_name: exam.name,
          school_year: exam.school_year,
          subjects,
          total,
          out_of: scores.length * MAX_MARK,
          percent: scores.length ? round1((total * 100) / (scores.length * MAX_MARK)) : null,
          attendance: count ? { ...count, percent: Math.round((count.present * 100) / count.marked) } : null,
          ...(areas.length
            ? { grades: areas.map(({ id, name }) => ({ area_id: id, name, grade: grades[n]![id] ?? null })) }
            : {}),
        };
      })
      .sort((a, b) => a.student_name.localeCompare(b.student_name));

    await inChunks(cards, (card) => kv.put(cardKey(card.student_id, examId, divisionId), JSON.stringify(card)));
    const ids = cards.map((c) => c.student_id);
    const gone = (before?.student_ids ?? []).filter((id) => !ids.includes(id));
    await inChunks(gone, (id) => kv.delete(cardKey(id, examId, divisionId)));
    const set: CardSet = {
      exam_id: examId,
      division_id: divisionId,
      status: 'draft',
      student_ids: ids,
      incomplete: cards.filter((c) => c.subjects.some((s) => s.score === null)).length,
      prepared_at: new Date().toISOString(),
      approved_at: null,
      approved_by_name: '',
    };
    await kv.put(setKey(examId, divisionId), JSON.stringify(set));
    return { ok: true as const, cards: cards.length };
  });
}

/**
 * Approving shows the cards to parents; withdrawing hides them again. `preparedAt` is what the
 * principal looked at: cards made again in the meantime must be looked at first.
 */
export async function decideReportCards(
  kv: KVNamespace,
  userId: string,
  examId: string,
  divisionId: string,
  action: 'approve' | 'withdraw',
  preparedAt: string,
): Promise<{ ok: true } | Fail<'NOT_FOUND' | 'NOT_PRINCIPAL' | 'CHANGED'>> {
  const principal = await principalOf(kv, await readSettings(kv));
  if (principal?.user_id !== userId) return { ok: false, code: 'NOT_PRINCIPAL' };
  return withKeyLock(setKey(examId, divisionId), async () => {
    const set = await getJson<CardSet>(kv, setKey(examId, divisionId));
    if (!set) return { ok: false as const, code: 'NOT_FOUND' as const };
    if (set.status !== (action === 'approve' ? 'draft' : 'approved') || set.prepared_at !== preparedAt) {
      return { ok: false as const, code: 'CHANGED' as const };
    }
    const approve = action === 'approve';
    const next: CardSet = {
      ...set,
      status: approve ? 'approved' : 'draft',
      approved_at: approve ? new Date().toISOString() : null,
      approved_by_name: approve ? ((await findUserById(kv, userId))?.display_name ?? '') : '',
    };
    await kv.put(setKey(examId, divisionId), JSON.stringify(next));
    return { ok: true as const };
  });
}

export type PrintableCard = ReportCard & { approved_at: string | null; approved_by_name: string };

/** One class, or one child of it, for printing. A draft is printed as a draft. */
export async function printableCards(kv: KVNamespace, examId: string, divisionId: string, studentId?: string) {
  const [set, settings] = await Promise.all([getJson<CardSet>(kv, setKey(examId, divisionId)), readSettings(kv)]);
  if (!set) return null;
  const cards = (await readCards(kv, set)).filter((c) => !studentId || c.student_id === studentId);
  if (cards.length === 0) return null;
  const { approved_at, approved_by_name } = set;
  return { settings, cards: cards.map((c): PrintableCard => ({ ...c, approved_at, approved_by_name })) };
}

// --- Parent ---

/** The approved cards of a child, the latest exam first. */
export async function childReportCards(kv: KVNamespace, userId: string, studentId: string) {
  const access = await linkedContactStudentView(kv, userId, studentId);
  if (!access.ok) return access;
  const prefix = cardKey(studentId, '', '').slice(0, -1);
  const page = await kv.list({ prefix });
  const found = await Promise.all(
    page.keys.map(async ({ name }) => {
      const [examId, divisionId] = name.slice(prefix.length).split(':') as [string, string];
      const set = await getJson<CardSet>(kv, setKey(examId, divisionId));
      if (set?.status !== 'approved' || !set.student_ids.includes(studentId)) return [];
      const card = await getJson<ReportCard>(kv, name);
      const { approved_at, approved_by_name } = set;
      return card ? [{ ...card, division_id: divisionId, approved_at, approved_by_name }] : [];
    }),
  );
  const order = (await listDefinedExams(kv)).map((e) => e.id);
  return {
    ok: true as const,
    data: found
      .flat()
      .sort((a, b) => b.school_year.localeCompare(a.school_year) || order.indexOf(b.exam_id) - order.indexOf(a.exam_id)),
  };
}
