import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import type { TeacherMarksAssignmentSummary } from '../../api/marks';
import {
  checkMarksSheet,
  downloadMarksSheet,
  saveMarksSheetMobile,
  type SheetChange,
  type SheetCheck,
} from '../../api/marks-sheet';
import { pickSpreadsheet, shareSpreadsheet } from '../../lib/spreadsheet-file';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';

type Props = {
  assignment: TeacherMarksAssignmentSummary;
  definedExamId: string | null;
  definedExamLabel: string;
  onBack: () => void;
  onSaved: () => void;
};

/** F54 — take the class list as an Excel file, fill it in, check it here and save it. */
export function TeacherMarksSheetScreen({ assignment, definedExamId, definedExamLabel, onBack, onSaved }: Props) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const [busy, setBusy] = useState<'get' | 'read' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<SheetCheck | null>(null);
  const scope = { assignmentId: assignment.assignment_id, definedExamId };

  async function run(step: 'get' | 'read' | 'save', work: () => Promise<void>) {
    setBusy(step);
    setError(null);
    try {
      await work();
    } catch {
      setError(step);
    }
    setBusy(null);
  }

  const getFile = () =>
    run('get', async () => {
      const bytes = await downloadMarksSheet(scope, i18n.language);
      await shareSpreadsheet(bytes, [assignment.class_label, assignment.subject_name, definedExamLabel]);
    });

  const readFile = () =>
    run('read', async () => {
      const bytes = await pickSpreadsheet();
      if (!bytes) return;
      setCheck(null);
      const result = await checkMarksSheet(scope, bytes);
      if (result.ok) setCheck(result.check);
      else setError(result.error);
    });

  const save = (changes: SheetChange[]) =>
    run('save', async () => {
      await callAuthed((token) => saveMarksSheetMobile(token, scope, changes));
      Alert.alert(t('teacher.marksSheet.saved', { count: changes.length }));
      onSaved();
    });

  const mark = (score: number | null) => (score === null ? t('teacher.marksSheet.noMark') : String(score));

  function changeRow(change: SheetChange) {
    const value = change.score_changed
      ? change.old_score === null
        ? mark(change.score)
        : t('teacher.marksSheet.fromTo', { from: change.old_score, to: mark(change.score) })
      : t('teacher.marksSheet.remarkOnly');
    return (
      <ListRow
        key={change.student_id}
        title={change.name}
        subtitle={change.feedback ?? undefined}
        subtitleLines={2}
        meta={change.published ? t('teacher.marksSheet.alreadyPublished') : undefined}
        trailing={<Text style={styles.value}>{value}</Text>}
      />
    );
  }

  function result({ problems, changes, unchanged, without_mark, other_sheet, title }: SheetCheck) {
    const published = changes.filter((c) => c.published).length;
    return (
      <>
        {other_sheet ? (
          <Notice
            tone="warning"
            title={t('teacher.marksSheet.otherSheet.title')}
            message={t('teacher.marksSheet.otherSheet.body', { file: other_sheet, here: title })}
          />
        ) : null}
        {problems.length > 0 ? (
          <>
            <Notice
              title={t('teacher.marksSheet.problems.title', { count: problems.length })}
              message={t('teacher.marksSheet.problems.body')}
            />
            <Section title={t('teacher.marksSheet.problems.list')}>
              <ListGroup inset={false}>
                {problems.map((p) => (
                  <ListRow
                    key={p.row}
                    title={[t('teacher.marksSheet.row', { row: p.row }), p.name].filter(Boolean).join(': ')}
                    subtitle={t(`teacher.marksSheet.problem.${p.error}`)}
                  />
                ))}
              </ListGroup>
            </Section>
          </>
        ) : changes.length === 0 ? (
          <Notice tone="info" message={t('teacher.marksSheet.nothing')} />
        ) : (
          <>
            {published > 0 ? (
              <Notice tone="warning" message={t('teacher.marksSheet.publishedNote', { count: published })} />
            ) : null}
            <Section
              title={t('teacher.marksSheet.changes', { count: changes.length })}
              footnote={unchanged > 0 ? t('teacher.marksSheet.unchanged', { count: unchanged }) : undefined}
            >
              <ListGroup inset={false}>{changes.map(changeRow)}</ListGroup>
            </Section>
            {without_mark.length > 0 ? (
              <Notice
                tone="info"
                title={t('teacher.marksSheet.without', { count: without_mark.length })}
                message={without_mark.join(', ')}
              />
            ) : null}
            <GlassButton onPress={() => void save(changes)} loading={busy === 'save'} disabled={busy !== null}>
              {t('teacher.marksSheet.save', { count: changes.length })}
            </GlassButton>
            <Text style={styles.note}>{t('teacher.marksSheet.draftNote')}</Text>
          </>
        )}
      </>
    );
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={t('teacher.marksSheet.title')}
        subtitle={[assignment.class_label, assignment.subject_name, definedExamLabel].filter(Boolean).join(', ')}
        onBack={onBack}
      />
      <Section title={t('teacher.marksSheet.step1')} footnote={t('teacher.marksSheet.step1Hint')}>
        <GlassButton
          variant="secondary"
          onPress={() => void getFile()}
          loading={busy === 'get'}
          disabled={busy !== null}
        >
          {t('teacher.marksSheet.get')}
        </GlassButton>
      </Section>
      <Section title={t('teacher.marksSheet.step2')} footnote={t('teacher.marksSheet.step2Hint')}>
        <GlassButton
          variant={check?.changes.length && !check.problems.length ? 'secondary' : 'primary'}
          onPress={() => void readFile()}
          loading={busy === 'read'}
          disabled={busy !== null}
        >
          {t(check ? 'teacher.marksSheet.chooseAgain' : 'teacher.marksSheet.choose')}
        </GlassButton>
      </Section>
      {error ? <Notice message={t(`teacher.marksSheet.error.${error}`)} /> : null}
      {check ? result(check) : null}
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  value: {
    maxWidth: '45%',
    fontSize: typeScale.body,
    fontFamily: fonts.semibold,
    color: colors.text,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  note: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
