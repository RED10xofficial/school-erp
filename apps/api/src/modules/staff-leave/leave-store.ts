/**
 * F40 — teachers' own leave (KV). Separate from children's leave (F11): it holds staff data that no
 * parent and no other teacher may see. Record ids start with the first day of the leave.
 */
import { addDays, addToIndex, datedRows, indexedRows, newDatedId, purgeDated } from '../../lib/dated-keys';
import { withKeyLock } from '../../lib/key-lock';
import { schoolYearStart } from '../../lib/school-year';
import { schoolHolidays } from '../calendar/calendar-store';
import { todayIst } from '../fees/fees-store';
import type { OpBudget } from '../retention/expire';
import { getTeacher } from '../roster/roster-store';
import { getSettings, weekdayOf } from '../timetable/timetable-store';

export const LEAVE_TYPES = ['casual', 'sick', 'other'] as const;
export type StaffLeaveType = (typeof LEAVE_TYPES)[number];
/** School days a teacher may take in one school year. Null: the school has set no limit. */
export type Allowances = Record<StaffLeaveType, number | null>;

export type StaffLeave = {
  id: string;
  teacher_id: string;
  type: StaffLeaveType;
  start: string;
  end: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  /** What the office wrote with its answer. */
  note: string;
  /** Written down by the office, not applied for in the app. */
  by_office: boolean;
  created_at: string;
};

export type LeaveInput = Pick<StaffLeave, 'type' | 'start' | 'end' | 'reason'>;

/** A teacher who was ill applies after coming back. */
const MAX_DAYS_LATE = 30;
const MAX_DAYS_AHEAD = 365;
export const MAX_DAYS = 180;

const PREFIX = 'staff-leave:item:';
const SETTINGS = 'staff-leave:settings';
const leaveKey = (id: string) => `${PREFIX}${id}`;
const teacherKey = (teacherId: string) => `staff-leave:teacher:${teacherId}`;

type Fail<C extends string> = { ok: false; code: C };
const fail = <C extends string>(code: C): Fail<C> => ({ ok: false, code });

const isOpen = (l: StaffLeave) => l.status === 'pending' || l.status === 'approved';

export async function getAllowances(kv: KVNamespace): Promise<Allowances> {
  const raw = await kv.get(SETTINGS);
  return raw ? (JSON.parse(raw) as Allowances) : { casual: null, sick: null, other: null };
}

export const saveAllowances = (kv: KVNamespace, allowances: Allowances) =>
  kv.put(SETTINGS, JSON.stringify(allowances));

async function getLeave(kv: KVNamespace, id: string): Promise<StaffLeave | null> {
  const raw = await kv.get(leaveKey(id));
  return raw ? (JSON.parse(raw) as StaffLeave) : null;
}

export const teacherLeave = async (kv: KVNamespace, teacherId: string) =>
  (await indexedRows<StaffLeave>(kv, teacherKey(teacherId), PREFIX)).sort((a, b) => b.start.localeCompare(a.start));

/** Leave with at least one day from `from` to `to`. */
export const leaveBetween = async (kv: KVNamespace, from: string, to: string) =>
  (await datedRows<StaffLeave>(kv, PREFIX, addDays(from, -MAX_DAYS), to)).filter((l) => l.end >= from);

/** Everything the office may still have to answer. */
export async function pendingLeave(kv: KVNamespace): Promise<StaffLeave[]> {
  const today = todayIst();
  const rows = await datedRows<StaffLeave>(kv, PREFIX, addDays(today, -MAX_DAYS), addDays(today, MAX_DAYS_AHEAD));
  return rows.filter((l) => l.status === 'pending');
}

/** Counts the days on which the school is open: not the weekly days off, and no holidays. */
export async function schoolDayCounter(kv: KVNamespace) {
  const [{ days }, isHoliday] = await Promise.all([getSettings(kv), schoolHolidays(kv)]);
  const isSchoolDay = (date: string) => days.includes(weekdayOf(date)) && !isHoliday(date);
  const count = (start: string, end: string) => {
    let total = 0;
    for (let day = start; day <= end; day = addDays(day, 1)) if (isSchoolDay(day)) total += 1;
    return total;
  };
  return { isSchoolDay, count };
}

type Counter = Awaited<ReturnType<typeof schoolDayCounter>>;

/** Approved and waiting days of each type in the current school year. */
export function balances(rows: StaffLeave[], allowances: Allowances, counter: Counter) {
  const from = schoolYearStart();
  const to = addDays(`${Number(from.slice(0, 4)) + 1}-06-01`, -1);
  const days = (type: StaffLeaveType, status: StaffLeave['status']) =>
    rows
      .filter((l) => l.type === type && l.status === status && l.end >= from && l.start <= to)
      .reduce((sum, l) => sum + counter.count(l.start < from ? from : l.start, l.end > to ? to : l.end), 0);
  return LEAVE_TYPES.map((type) => ({
    type,
    allowed: allowances[type],
    taken: days(type, 'approved'),
    waiting: days(type, 'pending'),
  }));
}

export async function addLeave(
  kv: KVNamespace,
  teacherId: string,
  input: LeaveInput,
  byOffice: boolean,
): Promise<{ ok: true; leave: StaffLeave } | Fail<'NOT_FOUND' | 'BAD_DATE' | 'NO_SCHOOL_DAY' | 'OVERLAP'>> {
  if ((await getTeacher(kv, teacherId))?.status !== 'active') return fail('NOT_FOUND');
  const today = todayIst();
  const { start, end } = input;
  if (
    end < start ||
    start < addDays(today, -MAX_DAYS_LATE) ||
    start > addDays(today, MAX_DAYS_AHEAD) ||
    end > addDays(start, MAX_DAYS - 1)
  ) {
    return fail('BAD_DATE');
  }
  if ((await schoolDayCounter(kv)).count(start, end) === 0) return fail('NO_SCHOOL_DAY');
  return withKeyLock(teacherKey(teacherId), async () => {
    const others = (await teacherLeave(kv, teacherId)).filter(isOpen);
    if (others.some((l) => l.start <= end && start <= l.end)) return fail('OVERLAP');
    const leave: StaffLeave = {
      ...input,
      id: newDatedId(start),
      teacher_id: teacherId,
      status: byOffice ? 'approved' : 'pending',
      note: '',
      by_office: byOffice,
      created_at: new Date().toISOString(),
    };
    await kv.put(leaveKey(leave.id), JSON.stringify(leave));
    await addToIndex(kv, teacherKey(teacherId), leave.id);
    return { ok: true as const, leave };
  });
}

async function change<C extends string>(
  kv: KVNamespace,
  id: string,
  next: (leave: StaffLeave) => Partial<StaffLeave> | Fail<C>,
): Promise<{ ok: true; leave: StaffLeave } | Fail<C | 'NOT_FOUND'>> {
  const found = await getLeave(kv, id);
  if (!found) return fail('NOT_FOUND');
  // The same lock as for new leave, which looks at the state of the others.
  return withKeyLock(teacherKey(found.teacher_id), async () => {
    const leave = (await getLeave(kv, id)) ?? found;
    const patch = next(leave);
    if ('ok' in patch) return patch as Fail<C>;
    const changed: StaffLeave = { ...leave, ...patch };
    await kv.put(leaveKey(id), JSON.stringify(changed));
    return { ok: true as const, leave: changed };
  });
}

export const decideLeave = (kv: KVNamespace, id: string, approve: boolean, note: string) =>
  change(kv, id, (leave) =>
    leave.status === 'pending' ? { status: approve ? 'approved' : 'rejected', note } : fail('CLOSED'),
  );

/** The teacher can take back leave that is still waiting, or approved leave that has not started. */
export const withdrawLeave = (kv: KVNamespace, id: string, teacherId: string) =>
  change(kv, id, (leave) => {
    if (leave.teacher_id !== teacherId) return fail('NOT_FOUND');
    const open = leave.status === 'pending' || (leave.status === 'approved' && leave.start > todayIst());
    return open ? { status: 'cancelled' } : fail('CLOSED');
  });

/**
 * The office ends approved leave. On leave that has started, the days until yesterday stay: the
 * teacher is back today. Any other leave is cancelled completely.
 */
export const endLeave = (kv: KVNamespace, id: string) =>
  change(kv, id, (leave) => {
    if (leave.status !== 'approved') return fail('CLOSED');
    const today = todayIst();
    return leave.start < today && today <= leave.end ? { end: addDays(today, -1) } : { status: 'cancelled' };
  });

/** Kept for the whole current school year, or the days taken could no longer be counted. */
export function purgeStaffLeave(kv: KVNamespace, cutoff: string, budget: OpBudget) {
  const keep = addDays(schoolYearStart(), -MAX_DAYS);
  return purgeDated(kv, PREFIX, teacherKey, cutoff < keep ? cutoff : keep, budget, 'teacher_id');
}
