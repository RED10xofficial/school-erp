import { useTranslation } from 'react-i18next';

import { getChildExamsMobile, type ExamDates } from '../../api/exams';
import { callConsented } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { getChildTimetableMobile, type Timetable } from '../../api/timetable';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { TimetableTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { ExamDatesSection } from '../exams/ExamDatesSection';
import { ClassChangesNotice } from '../staff-leave/ClassChangesNotice';
import { TimetableWeek } from './TimetableWeek';

/** F34 — the weekly timetable of the child's class. */
export function ParentTimetableScreen({ studentId }: { studentId: string }) {
  const { t } = useTranslation();
  const child = useSelectedChild();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.timetable(studentId),
    queryFn: () => callConsented<Timetable>(getChildTimetableMobile),
  });
  const exams = useRefreshableQuery({
    queryKey: parentKeys.exams(studentId),
    queryFn: () => callConsented<ExamDates>(getChildExamsMobile),
  });
  const timetable = data && !data.frozen ? data.data : null;

  return (
    <Screen refreshing={refreshing} onRefresh={() => (refresh(), exams.refresh())}>
      <ScreenHeader title={t('timetable.title')} subtitle={child.display_name} />
      <ClassChangesNotice studentId={studentId} />
      <ExamDatesSection exams={exams.data?.frozen ? null : exams.data?.data} error={exams.error} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('timetable.error')}
        onRetry={refresh}
        frozen={data?.frozen}
        frozenMessage={t('parent.privacy.frozen')}
        empty={!timetable?.lessons.length}
        emptyTitle={t('timetable.empty.parent')}
        emptyIcon={TimetableTabIcon}
      >
        {timetable ? (
          <TimetableWeek timetable={timetable} detail={(lesson) => lesson.teacher_name ?? undefined} />
        ) : null}
      </AsyncState>
    </Screen>
  );
}
