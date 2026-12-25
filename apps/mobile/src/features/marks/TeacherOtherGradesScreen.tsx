import { usePreventRemove, useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed } from '../../api/http';
import { getClassGradesMobile, saveClassGradesMobile, type ClassGrades } from '../../api/other-grades';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { ChipRow } from '../../ui/form/ChipRow';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';

const NONE = '–';

/** F54 — the class teacher's grades beyond exams, one area at a time. */
export function TeacherOtherGradesScreen({ examId, onBack }: { examId: string; onBack: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const navigation = useNavigation();
  const [chosen, setChosen] = useState<string | null>(null);
  /** Child → area → letter; only what was changed here, so a refresh keeps it. */
  const [changes, setChanges] = useState<Record<string, Record<string, string | null>>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<'saved' | 'save' | 'CHANGED' | null>(null);
  const queryKey = teacherKeys.otherGrades(examId);
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey,
    queryFn: () => callAuthed<ClassGrades>((token) => getClassGradesMobile(token, examId)),
  });
  const area = data?.areas.find((a) => a.id === chosen) ?? data?.areas[0];
  const students = data?.students ?? [];
  const changed = Object.keys(changes).length;

  usePreventRemove(changed > 0, ({ data: { action } }) =>
    Alert.alert(t('teacher.otherGrades.leave.title'), t('teacher.otherGrades.leave.body'), [
      { text: t('teacher.otherGrades.leave.stay'), style: 'cancel' },
      { text: t('teacher.otherGrades.leave.discard'), style: 'destructive', onPress: () => navigation.dispatch(action) },
    ]),
  );

  const letterOf = (student: ClassGrades['students'][number], areaId: string) => {
    const change = changes[student.student_id]?.[areaId];
    return change === undefined ? (student.grades[areaId] ?? null) : change;
  };
  const left = area ? students.filter((s) => letterOf(s, area.id) === null).length : 0;

  function setLetter(student: ClassGrades['students'][number], areaId: string, letter: string | null) {
    setResult(null);
    setChanges((old) => {
      const own = { ...old[student.student_id], [areaId]: letter };
      // Back to what is saved: no longer a change.
      if ((student.grades[areaId] ?? null) === letter) delete own[areaId];
      const next = { ...old, [student.student_id]: own };
      if (Object.keys(own).length === 0) delete next[student.student_id];
      return next;
    });
  }

  async function save() {
    setBusy(true);
    setResult(null);
    try {
      const rows = Object.entries(changes).map(([student_id, grades]) => ({ student_id, grades }));
      const next = await callAuthed<ClassGrades>((token) => saveClassGradesMobile(token, examId, rows));
      queryClient.setQueryData(queryKey, next);
      setChanges({});
      setResult('saved');
    } catch (e) {
      const stale = e instanceof ApiError && e.code === 'CHANGED';
      if (stale) {
        // An area or a child is gone; what was chosen no longer fits.
        setChanges({});
        await queryClient.invalidateQueries({ queryKey });
      }
      setResult(stale ? 'CHANGED' : 'save');
    }
    setBusy(false);
  }

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader
        title={t('teacher.otherGrades.title')}
        subtitle={data ? `${data.class_label}, ${data.exam_name}` : undefined}
        onBack={onBack}
      />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('teacher.otherGrades.error.load')}
        onRetry={refresh}
        empty={!area || students.length === 0}
        emptyTitle={t(area ? 'teacher.marks.rosterEmpty' : 'teacher.otherGrades.noAreas')}
        emptyMessage={area ? undefined : t('teacher.otherGrades.noAreasHint')}
      >
        {data && area ? (
          <>
            <Text style={styles.note}>{t('teacher.otherGrades.hint')}</Text>
            {data.report_status === 'none' ? null : (
              <Notice tone="warning" message={t(`teacher.otherGrades.report.${data.report_status}`)} />
            )}
            <ChipRow
              options={data.areas.map((a) => ({ value: a.id, label: a.name }))}
              value={area.id}
              onChange={setChosen}
            />
            <Text style={styles.note} accessibilityLiveRegion="polite">
              {t(left > 0 ? 'teacher.otherGrades.left' : 'teacher.otherGrades.allDone', { area: area.name, count: left })}
            </Text>
            {students.map((student) => (
              <GlassCard key={student.student_id} padding="md">
                <View style={styles.card} accessibilityLabel={student.name}>
                  <Text style={styles.name}>{student.name}</Text>
                  <SegmentedControl
                    options={[NONE, ...data.letters].map((letter) => ({ value: letter, label: letter }))}
                    value={letterOf(student, area.id) ?? NONE}
                    onChange={(letter) => setLetter(student, area.id, letter === NONE ? null : letter)}
                  />
                </View>
              </GlassCard>
            ))}
            {result === 'saved' ? <Notice tone="success" message={t('teacher.otherGrades.saved')} /> : null}
            {result === 'save' || result === 'CHANGED' ? (
              <Notice message={t(`teacher.otherGrades.error.${result}`)} />
            ) : null}
            <GlassButton onPress={() => void save()} loading={busy} disabled={busy || changed === 0}>
              {changed > 0 ? t('teacher.otherGrades.save', { count: changed }) : t('teacher.otherGrades.nothing')}
            </GlassButton>
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  note: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
  card: { gap: spacing.sm },
  name: { fontSize: typeScale.body + 1, fontFamily: fonts.semibold, color: colors.text },
}));
