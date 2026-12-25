/**
 * F40 — who takes the lessons and the attendance of a teacher on leave. Only the chosen names are
 * saved, per day. What has to be covered is worked out each time from approved leave and the current
 * timetable, so a choice stops counting (and stops giving access) as soon as one of them changes.
 */
import { addDays } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import { todayIst } from '../fees/fees-store';
import { deleteRecords, type ErasedPart, type OpBudget } from '../retention/expire';
import {
  getSubject,
  listClassesWithDivisions,
  listClassTeachers,
  listTeachers,
} from '../roster/roster-store';
import { activeAssignments, divisionSlots, getSettings, weekdayOf } from '../timetable/timetable-store';
import { leaveBetween, schoolDayCounter, type StaffLeave } from './leave-store';

const PREFIX = 'staff-cover:day:';
const dayKey = (date: string) => `${PREFIX}${date}`;
/** How far ahead teachers see what they will cover, and the office can plan. */
export const DAYS_AHEAD = 14;
/** Families see changes for one week. */
const FAMILY_DAYS = 6;

/** Teacher id for each item key. */
type Picks = Record<string, string>;

export type CoverItem = {
  key: string;
  kind: 'lesson' | 'register';
  division_id: string;
  class_label: string;
  /** Empty for the register. */
  period_id: string;
  start: string;
  end: string;
  subject_name: string;
  absent_id: string;
  absent_name: string;
  substitute_id: string | null;
  substitute_name: string | null;
  /** The timetable changed after the choice: the substitute now has a lesson at that time. */
  clash: boolean;
};

type Plan = {
  items: CoverItem[];
  away: StaffLeave[];
  /** Who could take an item: at school that day and without a lesson at that time. */
  options: (item: CoverItem) => { teacher_id: string; name: string; lessons: number; teaches_class: boolean }[];
};

async function getPicks(kv: KVNamespace, date: string): Promise<Picks> {
  const raw = await kv.get(dayKey(date));
  return raw ? (JSON.parse(raw) as Picks) : {};
}

const NOTHING: Plan = { items: [], away: [], options: () => [] };

/** Everything to cover on one day. The caller makes sure that the school is open. */
async function planDay(kv: KVNamespace, date: string): Promise<Plan> {
  const away = (await leaveBetween(kv, date, date)).filter((l) => l.status === 'approved');
  if (away.length === 0) return NOTHING;
  const [picks, settings, assignments, classes, classTeachers, teachers] = await Promise.all([
    getPicks(kv, date),
    getSettings(kv),
    activeAssignments(kv, date),
    listClassesWithDivisions(kv),
    listClassTeachers(kv),
    listTeachers(kv),
  ]);
  const awayIds = new Set(away.map((l) => l.teacher_id));
  const present = teachers.filter((t) => t.status === 'active' && !awayIds.has(t.id));
  const nameOf = (id: string) => teachers.find((t) => t.id === id)?.display_name ?? '';

  const day = weekdayOf(date);
  const divisions = await Promise.all(
    classes.flatMap((klass) =>
      klass.divisions.map(async (division) => ({
        id: division.id,
        label: `${klass.name} ${division.name}`,
        slots: (await divisionSlots(kv, division.id, settings)).filter((s) => s.day === day),
      })),
    ),
  );

  /** Periods in which each teacher has a lesson of their own. */
  const busy = new Map<string, Set<string>>();
  const items: CoverItem[] = [];
  const base = { substitute_id: null, substitute_name: null, clash: false };
  for (const division of divisions) {
    const here = { division_id: division.id, class_label: division.label, ...base };
    for (const { teacher_id: absent } of classTeachers.filter((c) => c.division_id === division.id)) {
      if (!awayIds.has(absent)) continue;
      items.push({
        ...here,
        key: `${absent}:${division.id}:register`,
        kind: 'register',
        period_id: '',
        start: '',
        end: '',
        subject_name: '',
        absent_id: absent,
        absent_name: nameOf(absent),
      });
    }
    for (const slot of division.slots) {
      const period = settings.periods.find((p) => p.id === slot.period_id)!;
      const taughtBy = assignments.filter((a) => a.division_id === division.id && a.subject_id === slot.subject_id);
      for (const teacherId of new Set(taughtBy.map((a) => a.teacher_id))) {
        busy.set(teacherId, (busy.get(teacherId) ?? new Set()).add(slot.period_id));
        if (!awayIds.has(teacherId)) continue;
        items.push({
          ...here,
          key: `${teacherId}:${division.id}:${slot.period_id}`,
          kind: 'lesson',
          period_id: slot.period_id,
          start: period.start,
          end: period.end,
          subject_name: (await getSubject(kv, slot.subject_id))?.name ?? '',
          absent_id: teacherId,
          absent_name: nameOf(teacherId),
        });
      }
    }
  }
  items.sort((a, b) => a.start.localeCompare(b.start) || a.class_label.localeCompare(b.class_label));

  const hasLesson = (teacherId: string, item: CoverItem) =>
    item.kind === 'lesson' && Boolean(busy.get(teacherId)?.has(item.period_id));
  for (const item of items) {
    const teacher = present.find((t) => t.id === picks[item.key]);
    if (!teacher) continue;
    item.substitute_id = teacher.id;
    item.substitute_name = teacher.display_name;
    item.clash = hasLesson(teacher.id, item);
  }

  const options: Plan['options'] = (item) =>
    present
      .filter(
        (t) =>
          !hasLesson(t.id, item) &&
          (item.kind === 'register' ||
            !items.some((i) => i.key !== item.key && i.period_id === item.period_id && i.substitute_id === t.id)),
      )
      .map((t) => ({
        teacher_id: t.id,
        name: t.display_name,
        lessons:
          (busy.get(t.id)?.size ?? 0) + items.filter((i) => i.kind === 'lesson' && i.substitute_id === t.id).length,
        teaches_class: assignments.some((a) => a.teacher_id === t.id && a.division_id === item.division_id),
      }))
      .sort(
        (a, b) =>
          Number(b.teaches_class) - Number(a.teaches_class) || a.lessons - b.lessons || a.name.localeCompare(b.name),
      );
  return { items, away, options };
}

// --- Office ---

export async function adminPlan(kv: KVNamespace, date: string) {
  const today = todayIst();
  const school_day = (await schoolDayCounter(kv)).isSchoolDay(date);
  const plan = school_day ? await planDay(kv, date) : NOTHING;
  const teachers = await listTeachers(kv);
  return {
    today,
    date,
    last_date: addDays(today, DAYS_AHEAD),
    school_day,
    away: plan.away.map((l) => ({
      teacher_id: l.teacher_id,
      name: teachers.find((t) => t.id === l.teacher_id)?.display_name ?? '',
      end: l.end,
    })),
    items: plan.items.map((item) => ({ ...item, options: date < today ? [] : plan.options(item) })),
  };
}

type Fail<C extends string> = { ok: false; code: C };

/** `teacherId` null: nobody takes it. */
export async function pickSubstitute(
  kv: KVNamespace,
  date: string,
  key: string,
  teacherId: string | null,
): Promise<{ ok: true } | Fail<'CLOSED' | 'NOT_FOUND' | 'NOT_FREE'>> {
  const today = todayIst();
  if (date < today || date > addDays(today, DAYS_AHEAD)) return { ok: false, code: 'CLOSED' };
  if (!(await schoolDayCounter(kv)).isSchoolDay(date)) return { ok: false, code: 'NOT_FOUND' };
  return withKeyLock(dayKey(date), async () => {
    const plan = await planDay(kv, date);
    const item = plan.items.find((i) => i.key === key);
    if (!item) return { ok: false as const, code: 'NOT_FOUND' as const };
    if (teacherId && !plan.options(item).some((o) => o.teacher_id === teacherId)) {
      return { ok: false as const, code: 'NOT_FREE' as const };
    }
    // Written from the plan, so that choices which no longer count are dropped.
    const picks: Picks = {};
    for (const i of plan.items) if (i.substitute_id) picks[i.key] = i.substitute_id;
    if (teacherId) picks[key] = teacherId;
    else delete picks[key];
    await kv.put(dayKey(date), JSON.stringify(picks));
    return { ok: true as const };
  });
}

// --- Teachers and families ---

/** Items with a substitute, for days on which somebody was chosen. Reads one key per day without any. */
async function covered(
  kv: KVNamespace,
  from: string,
  to: string,
  mayMatter: (picks: Picks) => boolean,
): Promise<(CoverItem & { date: string })[]> {
  const dates: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) dates.push(day);
  const picks = await Promise.all(dates.map((date) => getPicks(kv, date)));
  const relevant = dates.filter((_, i) => mayMatter(picks[i]!));
  if (relevant.length === 0) return [];
  const { isSchoolDay } = await schoolDayCounter(kv);
  const plans = await Promise.all(
    relevant.filter(isSchoolDay).map(async (date) => (await planDay(kv, date)).items.map((i) => ({ ...i, date }))),
  );
  return plans.flat().filter((i) => i.substitute_id !== null);
}

export async function teacherCovers(kv: KVNamespace, teacherId: string, days = DAYS_AHEAD) {
  const today = todayIst();
  const rows = await covered(kv, today, addDays(today, days), (picks) => Object.values(picks).includes(teacherId));
  return rows
    .filter((i) => i.substitute_id === teacherId)
    .map(({ date, key, kind, division_id, class_label, start, end, subject_name, absent_name }) => ({
      date,
      key,
      kind,
      division_id,
      class_label,
      start,
      end,
      subject_name,
      absent_name,
    }));
}

/** Without the reason: families only see who comes instead. */
export async function familyChanges(kv: KVNamespace, divisionId: string) {
  const today = todayIst();
  const rows = await covered(kv, today, addDays(today, FAMILY_DAYS), (picks) =>
    Object.keys(picks).some((key) => key.split(':')[1] === divisionId),
  );
  return rows
    .filter((i) => i.division_id === divisionId && i.kind === 'lesson')
    .map(({ date, start, end, subject_name, absent_name, substitute_name }) => ({
      date,
      start,
      end,
      subject_name,
      teacher_name: absent_name,
      substitute_name,
    }));
}

/** What a substitute may do in a class today. Null: nothing. */
export async function coverAccess(
  kv: KVNamespace,
  teacherId: string,
  divisionId: string,
): Promise<{ class_label: string; register: boolean } | null> {
  const rows = (await teacherCovers(kv, teacherId, 0)).filter((i) => i.division_id === divisionId);
  return rows.length > 0
    ? { class_label: rows[0]!.class_label, register: rows.some((i) => i.kind === 'register') }
    : null;
}

export async function purgeCovers(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  const before = cutoff.slice(0, 10);
  const { keys } = await kv.list({ prefix: PREFIX });
  const old = keys.map((k) => k.name.slice(PREFIX.length)).filter((date) => date < before);
  const { done, complete } = await deleteRecords(kv, old, dayKey, budget);
  return { deleted: done.length, complete };
}
