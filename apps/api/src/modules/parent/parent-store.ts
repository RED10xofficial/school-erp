import {
  findLinkedContactByUserId,
  getStudent,
  linkedContactStudentView,
  selectableStudentIdsForContact,
} from '../roster/roster-store';
import { updateSessionActiveStudent } from '../auth/session-store';
import { getTodayStatusForStudent } from '../attendance/attendance-store';

export const CHILD_SEARCH_THRESHOLD = 12;

export type LinkedChildSummary = {
  student_id: string;
  display_name: string;
  class_name: string;
  division_name: string;
};

function decodeCursor(cursor: string | undefined): number {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(atob(cursor)) as { o?: number };
    return typeof parsed.o === 'number' && parsed.o >= 0 ? parsed.o : 0;
  } catch {
    return 0;
  }
}

function encodeCursor(offset: number): string {
  return btoa(JSON.stringify({ o: offset }));
}

async function summarizeChild(
  kv: KVNamespace,
  userId: string,
  studentId: string,
): Promise<LinkedChildSummary | null> {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return null;
  return {
    student_id: view.view.id,
    display_name: view.view.name,
    class_name: view.view.class_name,
    division_name: view.view.division_name,
  };
}

export async function listLinkedContactChildren(
  kv: KVNamespace,
  userId: string,
  opts: { q?: string; cursor?: string; limit?: number },
) {
  const lc = await findLinkedContactByUserId(kv, userId);
  if (!lc) {
    return { items: [], total_active: 0, search_enabled: false, next_cursor: null };
  }

  const ids = await selectableStudentIdsForContact(kv, lc.id);
  ids.sort();
  const summaries: LinkedChildSummary[] = [];
  for (const sid of ids) {
    const row = await summarizeChild(kv, userId, sid);
    if (row) summaries.push(row);
  }

  const q = opts.q?.trim().toLowerCase();
  const filtered = q
    ? summaries.filter((s) => s.display_name.toLowerCase().includes(q))
    : summaries;

  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const offset = decodeCursor(opts.cursor);
  const page = filtered.slice(offset, offset + limit);
  const nextOffset = offset + limit;
  const next_cursor = nextOffset < filtered.length ? encodeCursor(nextOffset) : null;

  return {
    items: page,
    total_active: summaries.length,
    search_enabled: summaries.length > CHILD_SEARCH_THRESHOLD,
    next_cursor,
  };
}

export async function setActiveChildForSession(
  kv: KVNamespace,
  sessionId: string,
  userId: string,
  studentId: string,
) {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) {
    return { ok: false as const, code: view.code };
  }
  const updated = await updateSessionActiveStudent(kv, sessionId, studentId);
  if (!updated) return { ok: false as const, code: 'NOT_FOUND' as const };
  return {
    ok: true as const,
    active_student_id: studentId,
    child: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name,
    },
  };
}

export async function getDashboardShell(
  kv: KVNamespace,
  userId: string,
  activeStudentId: string | null | undefined,
) {
  if (!activeStudentId) return { ok: false as const, code: 'NOT_SET' as const };
  const view = await linkedContactStudentView(kv, userId, activeStudentId);
  if (!view.ok) return { ok: false as const, code: view.code };
  const student = await getStudent(kv, activeStudentId);
  const todayStatus = student ? await getTodayStatusForStudent(kv, student) : 'unmarked';
  const todayLabel = todayStatus.charAt(0).toUpperCase() + todayStatus.slice(1);
  return {
    ok: true as const,
    student: {
      student_id: view.view.id,
      display_name: view.view.name,
      class_name: view.view.class_name,
      division_name: view.view.division_name,
    },
    sections: [
      {
        id: 'overall_score',
        title: 'Overall achievement',
        placeholder: '—',
        href: null,
        trend: [
          { label: 'W1', value: 58 },
          { label: 'W2', value: 62 },
          { label: 'W3', value: 65 },
          { label: 'W4', value: 68 },
          { label: 'W5', value: 72 },
        ],
      },
      {
        id: 'attendance',
        title: 'Attendance',
        placeholder: `Today: ${todayLabel}`,
        href: '/parent/attendance',
        today_status: todayStatus,
        today_label: todayLabel,
      },
      {
        id: 'today_covered',
        title: 'Today in class',
        placeholder: 'Not published yet',
        href: null,
        items: [],
      },
      {
        id: 'home_assignments',
        title: 'Home assignments',
        placeholder: 'Nothing due right now',
        href: null,
        items: [],
      },
      { id: 'timetable', title: 'Timetable', placeholder: 'No schedule yet', href: null },
      { id: 'quick_links', title: 'Quick links', placeholder: 'Chat · Fees · Leave', href: null },
    ],
  };
}
