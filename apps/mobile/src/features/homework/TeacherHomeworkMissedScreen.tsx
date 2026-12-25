import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getHomeworkMissedMobile, type HomeworkMissed } from '../../api/homework';
import { callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { HomeworkTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

/** F52 — for the class teacher: who has homework missing, in all subjects. */
export function TeacherHomeworkMissedScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.homeworkMissed(),
    queryFn: () => callAuthed<HomeworkMissed>(getHomeworkMissedMobile),
  });
  const children = data?.children ?? [];

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader
        title={t('teacher.homework.missed.title')}
        subtitle={data ? `${data.class_name} ${data.division_name}`.trim() : undefined}
        onBack={onBack}
      />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('teacher.homework.error.load')}
        onRetry={refresh}
        empty={children.length === 0}
        emptyTitle={t(data?.checked ? 'teacher.homework.missed.none' : 'teacher.homework.missed.unchecked')}
        emptyIcon={HomeworkTabIcon}
      >
        <Text style={styles.note}>{t('teacher.homework.missed.note', { days: data?.days ?? 30 })}</Text>
        <ListGroup inset={false}>
          {children.map((child) => (
            <ListRow
              key={child.student_id}
              title={child.name}
              subtitle={child.subjects.map((s) => `${s.name}: ${s.count}`).join(' · ')}
              trailing={
                <Text style={styles.count}>
                  {t('teacher.homework.missed.count', { missed: child.missed, checked: child.checked })}
                </Text>
              }
            />
          ))}
        </ListGroup>
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  note: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
  count: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.text },
}));
