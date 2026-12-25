import type { TFunction } from 'i18next';

import type { LeaveApplication } from '../../api/leave';
import { formatDateLabel } from '../../lib/dates';

/** "3 Jun – 5 Jun", or for half a day "3 Jun · Morning". */
export function leaveDates(row: LeaveApplication, t: TFunction, language: string): string {
  const start = formatDateLabel(row.start_date, language);
  if (row.start_date !== row.end_date) return `${start} – ${formatDateLabel(row.end_date, language)}`;
  return row.day_part === 'full' ? start : `${start} · ${t(`leave.dayPart.${row.day_part}`)}`;
}
