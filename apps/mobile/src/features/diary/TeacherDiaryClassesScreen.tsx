import { useTranslation } from 'react-i18next';

import { listDiaryPlacesMobile, type DiaryPlace } from '../../api/diary';
import { callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { DiaryTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';

export const placeClass = (p: DiaryPlace) => `${p.class_name} ${p.division_name}`.trim();

/** F55 — the classes and subjects this teacher writes the diary for. */
export function TeacherDiaryClassesScreen({ onOpen }: { onOpen: (place: DiaryPlace) => void }) {
  const { t } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.diary(),
    queryFn: () => callAuthed<{ data: DiaryPlace[] }>(listDiaryPlacesMobile),
  });
  const places = data?.data ?? [];

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('diary.title')} subtitle={t('teacher.homework.choose')} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('diary.error.load')}
        onRetry={refresh}
        empty={places.length === 0}
        emptyTitle={t('teacher.homework.noClasses')}
        emptyIcon={DiaryTabIcon}
      >
        <ListGroup inset={false}>
          {places.map((place) => {
            const title = place.subject_name ?? t('diary.wholeClass');
            const written = place.written_today ? t('diary.writtenToday') : null;
            return (
              <ListRow
                key={place.id}
                title={title}
                subtitle={placeClass(place)}
                trailing={written ? <StatusPill label={written} tone="success" /> : null}
                onPress={() => onOpen(place)}
                accessibilityLabel={[title, placeClass(place), written].filter(Boolean).join(', ')}
              />
            );
          })}
        </ListGroup>
      </AsyncState>
    </Screen>
  );
}
