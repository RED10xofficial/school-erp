import type { LeaveApplication, LeaveApplicationStatus } from './leave-api';
import { matchesTableSearch } from './table-search';

export type LeaveGroupBy = 'none' | 'class' | 'division' | 'student';

export type LeaveDisplayRow =
  | { kind: 'group'; key: string; label: string; count: number }
  | { kind: 'application'; application: LeaveApplication };

function groupKey(application: LeaveApplication, groupBy: LeaveGroupBy): string {
  switch (groupBy) {
    case 'class':
      return application.class_name || '—';
    case 'division':
      return `${application.class_name} · ${application.division_name}`;
    case 'student':
      return application.student_id;
    default:
      return '';
  }
}

function groupLabel(application: LeaveApplication, groupBy: LeaveGroupBy): string {
  switch (groupBy) {
    case 'class':
      return application.class_name || '—';
    case 'division':
      return `${application.class_name} · ${application.division_name}`;
    case 'student':
      return application.student_display_name || '—';
    default:
      return '';
  }
}

export function buildLeaveDisplayRows(
  items: LeaveApplication[],
  groupBy: LeaveGroupBy,
): LeaveDisplayRow[] {
  const sorted = [...items].sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));

  if (groupBy === 'none') {
    return sorted.map((application) => ({ kind: 'application', application }));
  }

  const buckets = new Map<string, { label: string; applications: LeaveApplication[] }>();
  for (const application of sorted) {
    const key = groupKey(application, groupBy);
    const label = groupLabel(application, groupBy);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.applications.push(application);
    } else {
      buckets.set(key, { label, applications: [application] });
    }
  }

  const rows: LeaveDisplayRow[] = [];
  for (const [key, bucket] of [...buckets.entries()].sort((a, b) =>
    a[1].label.localeCompare(b[1].label, undefined, { sensitivity: 'base' }),
  )) {
    rows.push({ kind: 'group', key, label: bucket.label, count: bucket.applications.length });
    for (const application of bucket.applications) {
      rows.push({ kind: 'application', application });
    }
  }
  return rows;
}

export function leaveStatusTone(status: LeaveApplicationStatus): 'warning' | 'success' | 'blocked' {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'blocked';
  return 'warning';
}

export function showClassColumn(groupBy: LeaveGroupBy): boolean {
  return groupBy !== 'class' && groupBy !== 'division';
}

export function filterLeaveApplications(
  items: LeaveApplication[],
  search: string,
  statusLabel?: (status: LeaveApplicationStatus) => string,
): LeaveApplication[] {
  return items.filter((row) =>
    matchesTableSearch(
      search,
      row.student_display_name,
      row.admission_no,
      row.class_name,
      row.division_name,
      `${row.class_name} · ${row.division_name}`,
      row.reason,
      row.start_date,
      row.end_date,
      row.status,
      statusLabel?.(row.status),
    ),
  );
}
