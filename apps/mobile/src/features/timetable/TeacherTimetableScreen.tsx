import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import { getTeacherTimetableMobile, type Timetable } from '../../api/timetable';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { TimetableTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { TimetableWeek } from './TimetableWeek';

/** F34 — the teacher's own week, across all their classes. */
export function TeacherTimetableScreen() {
  const { t } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.timetable(),
    queryFn: () => callAuthed<Timetable>(getTeacherTimetableMobile),
  });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('timetable.title')} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('timetable.error')}
        onRetry={refresh}
        empty={!data?.lessons.length}
        emptyTitle={t('timetable.empty.teacher')}
        emptyIcon={TimetableTabIcon}
      >
        {data ? (
          <TimetableWeek
            timetable={data}
            detail={(lesson) => `${lesson.class_name} ${lesson.division_name}`.trim()}
          />
        ) : null}
      </AsyncState>
    </Screen>
  );
}
