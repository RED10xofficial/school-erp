import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { callConsented } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { getChildTimetableMobile, type Timetable } from '../../api/timetable';
import { formatDateLabel, schoolDay } from '../../lib/dates';
import { Notice } from '../../ui/layout/Notice';
import { byDate, changesOn } from './covers';

/** F40 — lessons that another teacher takes: today on the home page, this week with the timetable. */
export function ClassChangesNotice({ studentId, todayOnly = false }: { studentId: string; todayOnly?: boolean }) {
  const { t, i18n } = useTranslation();
  const { data } = useQuery({
    queryKey: parentKeys.timetable(studentId),
    queryFn: () => callConsented<Timetable>(getChildTimetableMobile),
  });
  const all = data && !data.frozen ? data.data.changes : undefined;
  const today = schoolDay(new Date().toISOString());
  const days = byDate(todayOnly ? changesOn(all, today) : (all ?? []));
  return (
    <>
      {days.map(({ date, rows }) => (
        <Notice
          key={date}
          tone="info"
          title={
            date === today
              ? t('parent.changes.today')
              : t('parent.changes.on', { date: formatDateLabel(date, i18n.language) })
          }
          message={rows
            .map((c) =>
              t('parent.changes.line', {
                time: c.start,
                subject: c.subject_name,
                substitute: c.substitute_name,
                teacher: c.teacher_name,
              }),
            )
            .join('\n')}
        />
      ))}
    </>
  );
}
