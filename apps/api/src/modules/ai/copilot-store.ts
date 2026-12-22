import {
  createAdminAnnouncement,
  previewAdminAudience,
  previewFeeOverdue,
} from '../announcements/admin-announce-store';
import { getAdminAttendanceSchoolDay } from '../attendance/attendance-store';
import { listRequests, withStudentLock as withKeyLock } from '../bus/bus-store';
import { createCalendarEvent } from '../calendar/calendar-store';
import { todayIst } from '../fees/fees-store';
import { listAdminLeaveApplications } from '../leave/leave-store';
import { listClassesWithDivisions } from '../roster/roster-store';
import type { CopilotIntent } from './copilot-provider';

/** F24 — answers from school data, and proposals that wait for the admin's approval. */

const PROPOSAL_TTL_S = 15 * 60;

type Scope = { class_id: string | null; division_id: string | null; class_label: string | null };

export type CopilotAction = Scope &
  (
    | { type: 'announce'; audience: 'school' | 'class' | 'division' | 'all_teachers' }
    | { type: 'fee_reminder'; min_days_overdue: number }
    | { type: 'event'; holiday: boolean }
  );

type ProposalRecord = {
  id: string;
  user_id: string;
  status: 'pending' | 'done' | 'rejected';
  expires_at: string;
  action: CopilotAction;
};

export type SchoolClass = Awaited<ReturnType<typeof listClassesWithDivisions>>[number];

/** The provider's class name is only a claim; it must match exactly one real class. */
export function resolveScope(
  classes: SchoolClass[],
  target: { class_name: string | null; division_name: string | null },
): Scope | null {
  if (!target.class_name) {
    return target.division_name ? null : { class_id: null, division_id: null, class_label: null };
  }
  const matches = classes.filter((c) => c.name === target.class_name);
  if (matches.length !== 1) return null;
  const klass = matches[0]!;
  if (!target.division_name) return { class_id: klass.id, division_id: null, class_label: klass.name };
  const division = klass.divisions.find((d) => d.name === target.division_name);
  return division
    ? { class_id: klass.id, division_id: division.id, class_label: `${klass.name} ${division.name}` }
    : null;
}

/** Counts only, worked out here: never by the provider, and never sent to it. */
export async function answerQuestion(
  kv: KVNamespace,
  topic: Extract<CopilotIntent, { kind: 'question' }>['topic'],
  scope: Scope,
): Promise<Record<string, number>> {
  switch (topic) {
    case 'attendance_today': {
      const { school_day } = await getAdminAttendanceSchoolDay(kv, todayIst());
      const classes = await listClassesWithDivisions(kv);
      const divisions = new Set(classes.find((c) => c.id === scope.class_id)?.divisions.map((d) => d.id));
      const marks = school_day.groups
        .filter((g) => !scope.class_id || (scope.division_id ? g.division_id === scope.division_id : divisions.has(g.division_id)))
        .flatMap((g) => g.students);
      const count = (status: string) => marks.filter((m) => m.status === status).length;
      return {
        total: marks.length,
        present: count('present'),
        absent: count('absent'),
        leave: count('leave'),
        unmarked: count('unmarked'),
      };
    }
    case 'pending_leave':
      return { count: (await listAdminLeaveApplications(kv, 'pending')).data.length };
    case 'bus_requests':
      return { count: (await listRequests(kv, 'open')).length };
    case 'overdue_fees': {
      const result = await previewFeeOverdue(kv, scope);
      return { count: result.ok ? result.preview.student_count : 0 };
    }
  }
}

/** People who would get it now. Worked out again on approval. */
export async function previewReach(kv: KVNamespace, action: CopilotAction) {
  if (action.type === 'event') return null;
  if (action.type === 'fee_reminder') {
    const result = await previewFeeOverdue(kv, action);
    return result.ok
      ? { delivered: result.preview.deliverable_count, skipped: result.preview.skipped_count }
      : null;
  }
  return previewAdminAudience(kv, {
    audience: action.audience,
    class_id: action.class_id ?? undefined,
    division_id: action.division_id ?? undefined,
  });
}

const proposalKey = (id: string) => `ai:copilot:proposal:${id}`;

async function putProposal(kv: KVNamespace, row: ProposalRecord): Promise<void> {
  await kv.put(proposalKey(row.id), JSON.stringify(row), { expirationTtl: PROPOSAL_TTL_S });
}

/** Holds what will be done, not the message text, which stays in the admin's browser. */
export async function createProposal(kv: KVNamespace, userId: string, action: CopilotAction): Promise<ProposalRecord> {
  const row: ProposalRecord = {
    id: crypto.randomUUID(),
    user_id: userId,
    status: 'pending',
    expires_at: new Date(Date.now() + PROPOSAL_TTL_S * 1000).toISOString(),
    action,
  };
  await putProposal(kv, row);
  return row;
}

type ProposalFailure = 'NOT_FOUND' | 'PROPOSAL_EXPIRED' | 'PROPOSAL_CLOSED';

async function openProposal(
  kv: KVNamespace,
  userId: string,
  id: string,
): Promise<{ ok: true; row: ProposalRecord } | { ok: false; code: ProposalFailure }> {
  const raw = await kv.get(proposalKey(id), { type: 'text' });
  const row = raw ? (JSON.parse(raw) as ProposalRecord) : null;
  if (!row || row.user_id !== userId) return { ok: false, code: 'NOT_FOUND' };
  if (row.status !== 'pending') return { ok: false, code: 'PROPOSAL_CLOSED' };
  if (row.expires_at <= new Date().toISOString()) return { ok: false, code: 'PROPOSAL_EXPIRED' };
  return { ok: true, row };
}

export type ApprovedContent = { title: string; body: string; start_date?: string; end_date?: string };

export type ExecuteResult =
  | { ok: true; action: CopilotAction; result_id: string; delivered_count: number | null }
  | { ok: false; code: ProposalFailure | 'VALIDATION_ERROR' | 'NO_MATCHING_STUDENTS' };

async function execute(
  kv: KVNamespace,
  userId: string,
  action: CopilotAction,
  content: ApprovedContent,
): Promise<ExecuteResult> {
  if (action.type === 'event') {
    const result = await createCalendarEvent(kv, {
      author_user_id: userId,
      title: content.title,
      body: content.body,
      start_date: content.start_date ?? '',
      end_date: content.end_date ?? content.start_date ?? '',
      scope: action.division_id ? 'division' : action.class_id ? 'class' : 'school',
      class_id: action.class_id,
      division_id: action.division_id,
      publish: true,
      kind: action.holiday ? 'holiday' : 'event',
    });
    return result.ok
      ? { ok: true, action, result_id: result.event.id, delivered_count: null }
      : { ok: false, code: 'VALIDATION_ERROR' };
  }
  const result = await createAdminAnnouncement(kv, {
    userId,
    title: content.title,
    body: content.body,
    audience: action.type === 'fee_reminder' ? 'fee_overdue' : action.audience,
    class_id: action.class_id ?? undefined,
    division_id: action.division_id ?? undefined,
    min_days_overdue: action.type === 'fee_reminder' ? action.min_days_overdue : undefined,
  });
  if (!result.ok) {
    return { ok: false, code: result.code === 'NO_MATCHING_STUDENTS' ? result.code : 'VALIDATION_ERROR' };
  }
  return { ok: true, action, result_id: result.announcement.id, delivered_count: result.delivered_count };
}

/**
 * Runs an approved proposal once. It is closed before it runs, so a crash half-way or a second
 * click cannot send it twice; it reopens only when nothing was written.
 * ponytail: the lock is per Worker instance, and KV has no compare-and-set.
 */
export async function approveProposal(
  kv: KVNamespace,
  userId: string,
  id: string,
  content: ApprovedContent,
): Promise<ExecuteResult> {
  return withKeyLock(`copilot:${id}`, async () => {
    const open = await openProposal(kv, userId, id);
    if (!open.ok) return open;
    await putProposal(kv, { ...open.row, status: 'done' });
    const result = await execute(kv, userId, open.row.action, content);
    if (!result.ok) await putProposal(kv, open.row);
    return result;
  });
}

export async function rejectProposal(kv: KVNamespace, userId: string, id: string) {
  return withKeyLock(`copilot:${id}`, async () => {
    const open = await openProposal(kv, userId, id);
    if (open.ok) await putProposal(kv, { ...open.row, status: 'rejected' });
    return open;
  });
}
