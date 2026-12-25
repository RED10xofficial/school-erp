import { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { ParentMarksExamSection } from './ParentMarksExamSection';
import { ParentMarksSkeleton } from '../../ui/ParentScreenSkeletons';
import { getLinkedContactMarkDetailMobile, getLinkedContactMarksExamsMobile, listLinkedContactMarksMobile } from '../../api/marks';
import type { DefinedExam, LinkedContactMarkDetail, LinkedContactMarksExamsPage, LinkedContactMarksSubjectRow } from '../../api/marks';
import type { ReportCard } from '../../api/exams';
import { callConsented } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { ReportCardsSection } from '../exams/ReportCardsSection';

const MAX_COMPARE = 3;


type ParentMarksScreenProps = {
  studentId: string;
  onBack?: () => void;
  onOpenReportCard: (card: ReportCard) => void;
};

export function ParentMarksScreen({ studentId, onBack, onOpenReportCard }: ParentMarksScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [detail, setDetail] = useState<LinkedContactMarkDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [examPage, setExamPage] = useState<LinkedContactMarksExamsPage | null>(null);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [examError, setExamError] = useState<string | null>(null);

  const { data, loading, refreshing, refresh } = useRefreshableQuery({
    queryKey: parentKeys.marks(studentId),
    queryFn: async () => {
      const result = await callConsented<{ subjects?: LinkedContactMarksSubjectRow[] }>(listLinkedContactMarksMobile);
      return result.frozen ? { frozen: true, subjects: [] } : { frozen: false, subjects: result.data.subjects ?? [] };
    },
  });

  const loadExams = useCallback(
    async (opts?: { detailExamId?: string; examIds?: string[] }) => {
      setExamError(null);
      const token = await getSessionToken();
      if (!token) {
        setExamError(t('parent.marks.error.load'));
        return;
      }
      const result = await getLinkedContactMarksExamsMobile(token, {
        detail_exam_id: opts?.detailExamId,
        exam_ids: opts?.examIds,
      });
      if (result.status === 403) {
        setExamPage(null);
        return;
      }
      if (!result.ok) {
        setExamError(t('parent.marks.error.load'));
        return;
      }
      setExamPage(result.body as LinkedContactMarksExamsPage);
    },
    [t],
  );

  useEffect(() => {
    if (!studentId) return;
    void loadExams();
  }, [studentId, loadExams]);

  useEffect(() => {
    if (!studentId) return;
    if (compareMode && compareIds.length > 0) {
      void loadExams({ examIds: compareIds });
      return;
    }
    if (!compareMode && selectedExamId) {
      void loadExams({ detailExamId: selectedExamId });
    }
  }, [studentId, compareMode, compareIds, selectedExamId, loadExams]);

  const subjects = data?.subjects ?? [];
  const frozen = data?.frozen ?? false;
  const catalog: DefinedExam[] = examPage?.catalog ?? [];

  async function openDetail(subjectId: string, status: LinkedContactMarksSubjectRow['status']) {
    if (status !== 'published') return;
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.marks.error.load'));
      return;
    }
    const result = await getLinkedContactMarkDetailMobile(token, subjectId);
    if (result.status === 403 || result.status === 404) {
      setError(t('parent.marks.notPublished'));
      setDetail(null);
      return;
    }
    if (!result.ok) {
      setError(t('parent.marks.error.load'));
      return;
    }
    setDetail(result.body as LinkedContactMarkDetail);
  }

  function handleRefresh() {
    setDetail(null);
    refresh();
    void queryClient.invalidateQueries({ queryKey: parentKeys.reportCards(studentId) });
    void loadExams(
      compareMode && compareIds.length > 0
        ? { examIds: compareIds }
        : selectedExamId
          ? { detailExamId: selectedExamId }
          : undefined,
    );
  }

  function onSelectExam(examId: string) {
    setSelectedExamId(examId);
    setCompareMode(false);
    setCompareIds([]);
  }

  function onToggleCompare() {
    if (compareMode) {
      setCompareMode(false);
      setCompareIds([]);
      if (selectedExamId) void loadExams({ detailExamId: selectedExamId });
      else void loadExams();
      return;
    }
    setCompareMode(true);
    setSelectedExamId(null);
    setDetail(null);
  }

  function onToggleCompareExam(examId: string) {
    setCompareIds((prev) => {
      if (prev.includes(examId)) return prev.filter((id) => id !== examId);
      if (prev.length >= MAX_COMPARE) {
        setExamError(t('parent.marks.exams.maxCompare'));
        return prev;
      }
      setExamError(null);
      return [...prev, examId];
    });
  }

  return (
    <View style={styles.root}>
      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('parent.marks.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('parent.marks.back')}</Text>
        </GlassPressable>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{t('parent.marks.title')}</Text>

          <ReportCardsSection studentId={studentId} onOpen={onOpenReportCard} />

          {catalog.length > 0 ? (
            <ParentMarksExamSection
              catalog={catalog}
              selectedExamId={selectedExamId}
              compareMode={compareMode}
              compareIds={compareIds}
              detailSubjects={examPage?.detail?.subjects ?? null}
              compareRows={examPage?.compare?.rows ?? null}
              onSelectExam={onSelectExam}
              onToggleCompare={onToggleCompare}
              onToggleCompareExam={onToggleCompareExam}
            />
          ) : null}

          {examError ? (
            <GlassCard style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{examError}</Text>
            </GlassCard>
          ) : null}

          {error && subjects.length === 0 ? (
            <GlassCard style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </GlassCard>
          ) : null}

          {loading ? (
            <ParentMarksSkeleton />
          ) : frozen ? (
            <GlassCard style={styles.banner}>
              <Text style={styles.warningText}>{t('parent.marks.frozen')}</Text>
            </GlassCard>
          ) : subjects.length === 0 ? (
            <Text style={styles.empty}>{t('parent.marks.empty')}</Text>
          ) : (
            subjects.map((row) => {
              const published = row.status === 'published';
              return (
                <GlassCard key={row.subject_id} style={styles.row}>
                  <GlassPressable
                    haptic="light"
                    onPress={() => void openDetail(row.subject_id, row.status)}
                    disabled={!published}
                    accessibilityRole={published ? 'button' : undefined}
                    accessibilityLabel={row.subject_name}
                    style={styles.rowPress}
                  >
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>{row.subject_name}</Text>
                      <Text style={published ? styles.score : styles.pending}>
                        {published
                          ? row.score == null
                            ? t('parent.marks.published')
                            : String(row.score)
                          : t('parent.marks.notPublished')}
                      </Text>
                    </View>
                    {published ? <Text style={styles.chevron}>›</Text> : null}
                  </GlassPressable>
                </GlassCard>
              );
            })
          )}

          {detail ? (
            <GlassCard style={styles.detail}>
              <Text style={styles.detailTitle}>{detail.subject_name}</Text>
              <Text style={styles.score}>
                {detail.score == null ? t('parent.marks.published') : String(detail.score)}
              </Text>
              {detail.feedback ? <Text style={styles.feedback}>{detail.feedback}</Text> : null}
              <Text style={styles.meta}>
                {t('parent.marks.publishedAt', {
                  date: new Date(detail.published_at).toLocaleDateString(),
                })}
              </Text>
            </GlassCard>
          ) : null}

          {error && subjects.length > 0 ? (
            <GlassCard style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </GlassCard>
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
  banner: { padding: spacing.md },
  row: { minHeight: touch.comfort },
  rowPress: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    minHeight: touch.comfort,
    gap: spacing.sm,
  },
  rowText: { flex: 1, gap: spacing.sm },
  rowLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  score: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.success,
    fontVariant: ['tabular-nums'],
  },
  pending: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  detail: { padding: spacing.lg, gap: spacing.sm },
  detailTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  feedback: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
    lineHeight: 22,
  },
  meta: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  warningText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warning,
    textAlign: 'center',
  },
  empty: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  errorText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
}));
