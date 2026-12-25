import { useTranslation } from 'react-i18next';

import { listHomeworkClassesMobile, type HomeworkClass } from '../../api/homework';
import { callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { HomeworkTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

export const classLabel = (c: HomeworkClass) => `${c.class_name} ${c.division_name}`.trim();

/** F33 — the classes and subjects this teacher can set homework for. */
export function TeacherHomeworkClassesScreen({
  onOpen,
  onOpenMissed,
}: {
  onOpen: (klass: HomeworkClass) => void;
  onOpenMissed: () => void;
}) {
  const { t } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.homeworkClasses(),
    queryFn: () => callAuthed<{ data: HomeworkClass[]; class_teacher: boolean }>(listHomeworkClassesMobile),
  });
  const classes = data?.data ?? [];

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('teacher.homework.title')} subtitle={t('teacher.homework.choose')} />
      {data?.class_teacher ? (
        <ListGroup inset={false}>
          <ListRow
            title={t('teacher.homework.missed.title')}
            subtitle={t('teacher.homework.missed.open')}
            onPress={onOpenMissed}
          />
        </ListGroup>
      ) : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('teacher.homework.error.load')}
        onRetry={refresh}
        empty={classes.length === 0}
        emptyTitle={t('teacher.homework.noClasses')}
        emptyIcon={HomeworkTabIcon}
      >
        <ListGroup inset={false}>
          {classes.map((klass) => (
            <ListRow
              key={klass.assignment_id}
              title={klass.subject_name}
              subtitle={classLabel(klass)}
              onPress={() => onOpen(klass)}
              accessibilityLabel={`${klass.subject_name}, ${classLabel(klass)}`}
            />
          ))}
        </ListGroup>
      </AsyncState>
    </Screen>
  );
}
