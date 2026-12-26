import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  commentHomeworkMobile,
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
import { formatDateLabel, schoolDay } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, type as typeScale } from '../../theme/tokens';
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
import { InlineNote, type InlineNoteTexts } from './InlineNote';
import { classLabel } from './TeacherHomeworkClassesScreen';

const COMMENT_TEXTS: InlineNoteTexts = {
  write: 'teacher.homework.comment.write',
  change: 'teacher.homework.comment.change',
  yours: 'teacher.homework.comment.yours',
  label: 'teacher.homework.comment.label',
  hint: 'teacher.homework.comment.hint',
  send: 'teacher.homework.comment.send',
  remove: 'teacher.homework.comment.remove',
  failed: 'teacher.homework.comment.failed',
};

type Props = {
  klass: HomeworkClass;
  homeworkId: string;
  onBack: () => void;
  onEdit: (homework: SavedHomework) => void;
};

/** F52 — one homework: what each family said or handed in (F59), and who has not done it. */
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
  // Who handed something in comes first: the rest of a big class would hide it.
  const all = data?.children ?? [];
  const children = [...all.filter((c) => c.work), ...all.filter((c) => !c.work)];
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

  async function comment(child: HomeworkCheckChild, sentAt: string, text: string) {
    const place = { assignmentId: klass.assignment_id, homeworkId, studentId: child.student_id };
    try {
      await callAuthed((token) => commentHomeworkMobile(token, place, sentAt, text));
    } finally {
      // Also after a failure: the family may have sent other files in the meantime.
      await queryClient.invalidateQueries({ queryKey: teacherKeys.homeworkClasses() });
    }
  }

  function handedIn(child: HomeworkCheckChild) {
    const { work } = child;
    if (!work) return null;
    return (
      <View style={styles.work}>
        <Text style={styles.meta}>
          {t(work.late ? 'teacher.homework.handedIn.late' : 'teacher.homework.handedIn', {
            date: formatDateLabel(schoolDay(work.sent_at), i18n.language),
          })}
        </Text>
        {child.again ? <Notice tone="info" message={t('teacher.homework.handedIn.again')} /> : null}
        <FileList files={work.files} />
        <InlineNote
          texts={COMMENT_TEXTS}
          about={child.name}
          note={child.comment ?? null}
          maxLength={500}
          onSave={(text) => comment(child, work.sent_at, text)}
        />
      </View>
    );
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
      >
        {handedIn(child)}
      </ListRow>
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
            {data.hand_in ? (
              <Text style={styles.meta}>
                {t('teacher.homework.handedInOf', { count: children.filter((c) => c.work).length, total: children.length })}
              </Text>
            ) : null}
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
                  hand_in: data.hand_in,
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
  work: { gap: spacing.sm, marginTop: spacing.sm },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
}));
