import { useState } from 'react';
import { Switch, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  getHomeworkCheckMobile,
  saveHomeworkCheckMobile,
  type HomeworkCheck,
  type HomeworkCheckChild,
  type HomeworkClass,
  type SavedHomework,
} from '../../api/homework';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { FileList } from '../../ui/files/FileList';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { classLabel } from './TeacherHomeworkClassesScreen';

type Props = {
  klass: HomeworkClass;
  homeworkId: string;
  onBack: () => void;
  onEdit: (homework: SavedHomework) => void;
};

/** F52 — one homework: what each family said, and who has not done it. */
export function TeacherHomeworkCheckScreen({ klass, homeworkId, onBack, onEdit }: Props) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { colors } = useAppTheme();
  /** Only what was changed here, so a refresh keeps it. */
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<'saved' | 'failed' | null>(null);
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.homeworkCheck(klass.assignment_id, homeworkId),
    queryFn: () =>
      callAuthed<HomeworkCheck>((token) => getHomeworkCheckMobile(token, klass.assignment_id, homeworkId)),
  });
  const children = data?.children ?? [];
  const isMissed = (child: HomeworkCheckChild) => changes[child.student_id] ?? child.missed;
  const missed = children.filter(isMissed);
  const toTell = missed.filter((child) => !child.missed).length;

  async function save() {
    setBusy(true);
    setResult(null);
    try {
      const ids = missed.map((child) => child.student_id);
      await callAuthed((token) => saveHomeworkCheckMobile(token, klass.assignment_id, homeworkId, ids));
      await queryClient.invalidateQueries({ queryKey: teacherKeys.homeworkClasses() });
      setChanges({});
      setResult('saved');
    } catch {
      setResult('failed');
    }
    setBusy(false);
  }

  function row(child: HomeworkCheckChild) {
    const lines = [
      t(`teacher.homework.family.${child.family ?? 'none'}`),
      child.away ? t('teacher.homework.away') : null,
      child.note ? t('teacher.homework.note', { text: child.note }) : null,
    ].filter(Boolean);
    return (
      <ListRow
        key={child.student_id}
        title={child.name}
        subtitle={lines.join('\n')}
        trailing={
          data?.can_check ? (
            <Switch
              value={isMissed(child)}
              disabled={busy}
              onValueChange={(on) => {
                setChanges((old) => ({ ...old, [child.student_id]: on }));
                setResult(null);
              }}
              trackColor={{ true: colors.errorText }}
              accessibilityLabel={t('teacher.homework.notDone', { name: child.name })}
            />
          ) : undefined
        }
      />
    );
  }

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader
        title={data?.title ?? t('teacher.homework.title')}
        subtitle={`${klass.subject_name}, ${classLabel(klass)}`}
        onBack={onBack}
      />
      <AsyncState loading={loading} error={error} errorMessage={t('teacher.homework.error.load')} onRetry={refresh}>
        {data ? (
          <>
            <Text style={styles.meta}>
              {t('teacher.homework.due', { date: formatDateLabel(data.due_on, i18n.language) })}
            </Text>
            {data.details ? <Text style={styles.body}>{data.details}</Text> : null}
            <FileList files={data.files} />
            <GlassButton
              variant="secondary"
              disabled={busy}
              onPress={() =>
                onEdit({
                  id: data.id,
                  title: data.title,
                  details: data.details,
                  due_on: data.due_on,
                  files: data.files,
                })
              }
            >
              {t('teacher.homework.edit')}
            </GlassButton>
            <Section title={t(data.can_check ? 'teacher.homework.check.title' : 'teacher.homework.check.families')}>
              <Text style={styles.meta}>
                {t(data.can_check ? 'teacher.homework.check.hint' : 'teacher.homework.check.later')}
              </Text>
              <ListGroup inset={false}>{children.map(row)}</ListGroup>
            </Section>
            {result === 'failed' ? <Notice message={t('teacher.homework.error.save')} /> : null}
            {result === 'saved' ? <Notice tone="success" message={t('teacher.homework.check.saved')} /> : null}
            {data.can_check && children.length > 0 ? (
              <>
                {toTell > 0 ? (
                  <Text style={styles.meta}>{t('teacher.homework.check.toTell', { count: toTell })}</Text>
                ) : null}
                <GlassButton onPress={() => void save()} loading={busy} disabled={busy}>
                  {t(missed.length > 0 ? 'teacher.homework.check.save' : 'teacher.homework.check.saveAll')}
                </GlassButton>
              </>
            ) : null}
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  meta: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
}));
