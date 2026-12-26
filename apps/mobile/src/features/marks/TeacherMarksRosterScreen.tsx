import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { GlassButton } from '../../ui/glass/GlassButton';
import { listTeacherMarksEntriesMobile, publishTeacherMarksAssignmentMobile, upsertTeacherMarksEntryMobile } from '../../api/marks';
import type { MarksEntry, TeacherMarksAssignmentSummary } from '../../api/marks';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { useTeacherAi } from '../ai/useTeacherAi';
import { TeacherMarksRosterRow } from './TeacherMarksRosterRow';

type TeacherMarksRosterScreenProps = {
  assignment: TeacherMarksAssignmentSummary;
  /** F20 — null = ad-hoc publish scope */
  definedExamId: string | null;
  definedExamLabel: string;
  onBack: () => void;
  onOpenSheet: () => void;
};

type DraftMap = Record<string, { score: string; feedback: string }>;

export function TeacherMarksRosterScreen({
  assignment,
  definedExamId,
  definedExamLabel,
  onBack,
  onOpenSheet,
}: TeacherMarksRosterScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [entries, setEntries] = useState<MarksEntry[]>([]);
  const [subjectName, setSubjectName] = useState(assignment.subject_name);
  const [drafts, setDrafts] = useState<DraftMap>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const ai = useTeacherAi();
  const [remarkFor, setRemarkFor] = useState<string | null>(null);

  /** F60: fills the remark box; the teacher edits it and saves as usual. */
  async function suggestRemark(studentId: string) {
    const score = Number(drafts[studentId]?.score.trim());
    if (!(score >= 0 && score <= 100)) return;
    setRemarkFor(studentId);
    const feedback = await ai.write({
      kind: 'remark',
      assignment_id: assignment.assignment_id,
      student_id: studentId,
      score,
    });
    if (feedback) setDrafts((prev) => ({ ...prev, [studentId]: { score: prev[studentId]?.score ?? '', feedback } }));
  }

  const load = useCallback(async () => {
    setError(null);
    setForbidden(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.marks.error.load'));
      return false;
    }
    const result = await listTeacherMarksEntriesMobile(
      token,
      assignment.assignment_id,
      definedExamId,
    );
    if (result.status === 403) {
      setForbidden(true);
      setEntries([]);
      return true;
    }
    if (!result.ok) {
      setError(t('teacher.marks.error.load'));
      return false;
    }
    const page = result.body as { subject_name?: string; entries?: MarksEntry[] };
    setSubjectName(page.subject_name ?? assignment.subject_name);
    const rows = page.entries ?? [];
    setEntries(rows);
    const next: DraftMap = {};
    for (const row of rows) {
      next[row.student_id] = {
        score: row.score == null ? '' : String(row.score),
        feedback: row.feedback ?? '',
      };
    }
    setDrafts(next);
    return true;
  }, [assignment.assignment_id, assignment.subject_name, definedExamId, t]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  const hasDrafts = useMemo(() => entries.some((e) => e.status === 'draft' && e.updated_at !== null), [entries]);

  async function saveRow(studentId: string) {
    const draft = drafts[studentId];
    if (!draft) return;
    setSavingId(studentId);
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.marks.error.save'));
      setSavingId(null);
      return;
    }
    const scoreRaw = draft.score.trim();
    const score = scoreRaw === '' ? null : Number(scoreRaw);
    if (scoreRaw !== '' && (Number.isNaN(score) || score! < 0 || score! > 100)) {
      setError(t('teacher.marks.error.score'));
      setSavingId(null);
      return;
    }
    const result = await upsertTeacherMarksEntryMobile(
      token,
      assignment.assignment_id,
      studentId,
      {
        score,
        feedback: draft.feedback.trim() || null,
        defined_exam_id: definedExamId,
      },
    );
    if (result.status === 403) {
      setForbidden(true);
      setSavingId(null);
      return;
    }
    if (!result.ok) {
      setError(t('teacher.marks.error.save'));
      setSavingId(null);
      return;
    }
    await load();
    setSavingId(null);
  }

  async function handlePublish() {
    setPublishing(true);
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.marks.error.publish'));
      setPublishing(false);
      return;
    }
    const result = await publishTeacherMarksAssignmentMobile(token, assignment.assignment_id, {
      defined_exam_id: definedExamId,
    });
    if (result.status === 403) {
      setForbidden(true);
      setPublishing(false);
      return;
    }
    if (!result.ok) {
      setError(t('teacher.marks.error.publish'));
      setPublishing(false);
      return;
    }
    const body = result.body as { published_count?: number; notified_count?: number };
    Alert.alert(
      t('teacher.marks.publishSuccess'),
      t('teacher.marks.publishSummary', {
        published: body.published_count ?? 0,
        notified: body.notified_count ?? 0,
      }),
    );
    await load();
    setPublishing(false);
  }

  return (
    <View style={styles.root}>
      <GlassPressable
        haptic="light"
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t('teacher.marks.back')}
        style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
      >
        <Text style={styles.backLabel}>‹ {t('teacher.marks.back')}</Text>
      </GlassPressable>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{subjectName}</Text>
          <Text style={styles.scopeLabel}>{`${assignment.class_label}, ${definedExamLabel}`}</Text>

          {!forbidden && entries.length > 0 ? (
            <GlassButton variant="secondary" onPress={onOpenSheet}>
              {t('teacher.marksSheet.open')}
            </GlassButton>
          ) : null}

          {hasDrafts ? (
            <GlassCard style={styles.banner} accessibilityRole="text">
              <Text style={styles.warningText}>{t('teacher.marks.draftBanner')}</Text>
            </GlassCard>
          ) : null}

          {error && !forbidden ? (
            <GlassCard style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </GlassCard>
          ) : null}

          {loading ? (
            <ActivityIndicator
              color={colors.brandText}
              style={styles.loader}
              accessibilityLabel={t('teacher.marks.loading')}
            />
          ) : forbidden ? (
            <GlassCard style={styles.banner}>
              <Text style={styles.warningText}>{t('teacher.marks.notAssigned')}</Text>
            </GlassCard>
          ) : entries.length === 0 && !error ? (
            <Text style={styles.empty}>{t('teacher.marks.rosterEmpty')}</Text>
          ) : (
            entries.map((row) => (
              <TeacherMarksRosterRow
                key={row.student_id}
                entry={row}
                draft={drafts[row.student_id] ?? { score: '', feedback: '' }}
                saving={savingId === row.student_id}
                onChange={(next) =>
                  setDrafts((prev) => ({ ...prev, [row.student_id]: next }))
                }
                onSave={() => void saveRow(row.student_id)}
                onSuggestRemark={ai.available ? () => void suggestRemark(row.student_id) : undefined}
                suggesting={ai.busy && remarkFor === row.student_id}
                remarkError={remarkFor === row.student_id && ai.error ? t(ai.error) : null}
              />
            ))
          )}

          {!forbidden && !loading ? (
            <GlassButton
              onPress={() => void handlePublish()}
              disabled={!hasDrafts}
              loading={publishing}
              accessibilityLabel={t('teacher.marks.publish')}
            >
              {t('teacher.marks.publish')}
            </GlassButton>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  root: { flex: 1 },
  scroll: { flex: 1 },
  stack: { gap: spacing.md },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  backLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  scopeLabel: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  banner: { padding: spacing.md },
  empty: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  loader: { marginTop: spacing.lg },
  errorText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
  warningText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warning,
    textAlign: 'center',
  },
}));
