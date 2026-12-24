import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { getLinkedContactLowAttendanceMobile, type LowAttendance } from '../../api/attendance';
import { callConsented } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { formatDateLabel } from '../../lib/dates';
import { Notice } from '../../ui/layout/Notice';

/** F36 — shown only while the child is below the school's limit. */
export function LowAttendanceNotice({ studentId }: { studentId: string }) {
  const { t, i18n } = useTranslation();
  const { data } = useQuery({
    queryKey: parentKeys.attendanceLow(studentId),
    queryFn: () => callConsented<{ low: LowAttendance | null }>(getLinkedContactLowAttendanceMobile),
  });
  const low = data && !data.frozen ? data.data.low : null;
  if (!low) return null;
  return (
    <Notice
      tone="warning"
      title={t('parent.attendance.low.title', { percent: low.percent })}
      message={t('parent.attendance.low.body', {
        present: low.present,
        marked: low.marked,
        date: formatDateLabel(low.since, i18n.language),
        limit: low.limit,
      })}
    />
  );
}
