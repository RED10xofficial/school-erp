import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from './GlassPanel';
import { GlassPressable } from './GlassPressable';
import type { DefinedExam, LinkedContactMarksExamSubject } from '../lib/api';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentMarksExamSectionProps = {
  catalog: DefinedExam[];
  selectedExamId: string | null;
  compareMode: boolean;
  compareIds: string[];
  detailSubjects: LinkedContactMarksExamSubject[] | null;
  compareRows: Array<{
    subject_name: string;
    cells: Array<{ status: string; score?: number }>;
  }> | null;
  onSelectExam: (examId: string) => void;
  onToggleCompare: () => void;
  onToggleCompareExam: (examId: string) => void;
};

export function ParentMarksExamSection({
  catalog,
  selectedExamId,
  compareMode,
  compareIds,
  detailSubjects,
  compareRows,
  onSelectExam,
  onToggleCompare,
  onToggleCompareExam,
}: ParentMarksExamSectionProps) {
  const { t } = useTranslation();

  if (catalog.length === 0) return null;

  return (
    <View style={styles.stack}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>{t('parent.marks.exams.section')}</Text>
        <GlassPressable
          haptic="light"
          onPress={onToggleCompare}
          accessibilityRole="button"
          accessibilityLabel={t('parent.marks.exams.compareToggle')}
          style={styles.compareBtn}
        >
          <Text style={compareMode ? styles.compareActive : styles.compareIdle}>
            {compareMode ? t('parent.marks.exams.compareDone') : t('parent.marks.exams.compare')}
          </Text>
        </GlassPressable>
      </View>

      {catalog.map((exam) => {
        const selected = compareMode ? compareIds.includes(exam.id) : selectedExamId === exam.id;
        return (
          <GlassPanel key={exam.id} style={styles.row}>
            <GlassPressable
              haptic="light"
              onPress={() =>
                compareMode ? onToggleCompareExam(exam.id) : onSelectExam(exam.id)
              }
              accessibilityRole="button"
              accessibilityLabel={exam.name}
              style={styles.rowPress}
            >
              <Text style={selected ? styles.rowLabelActive : styles.rowLabel}>{exam.name}</Text>
              {compareMode && selected ? (
                <Text style={styles.check}>✓</Text>
              ) : !compareMode && selected ? (
                <Text style={styles.chevron}>›</Text>
              ) : null}
            </GlassPressable>
          </GlassPanel>
        );
      })}

      {!compareMode && detailSubjects ? (
        <GlassPanel style={styles.detail}>
          <Text style={styles.detailTitle}>{t('parent.marks.exams.subjectBreakdown')}</Text>
          {detailSubjects.map((row) => (
            <View key={row.subject_id} style={styles.detailRow}>
              <Text style={styles.detailSubject}>{row.subject_name}</Text>
              <Text style={row.status === 'published' ? styles.score : styles.pending}>
                {row.status === 'published'
                  ? row.score == null
                    ? t('parent.marks.published')
                    : String(row.score)
                  : t('parent.marks.notPublished')}
              </Text>
            </View>
          ))}
        </GlassPanel>
      ) : null}

      {compareMode && compareRows && compareIds.length > 0 ? (
        <GlassPanel style={styles.detail}>
          <Text style={styles.detailTitle}>{t('parent.marks.exams.compareTitle')}</Text>
          {compareRows.map((row) => (
            <View key={row.subject_name} style={styles.compareRow}>
              <Text style={styles.detailSubject}>{row.subject_name}</Text>
              <View style={styles.cellRow}>
                {row.cells.map((cell, i) => (
                  <Text key={i} style={cell.status === 'published' ? styles.cellScore : styles.pending}>
                    {cell.status === 'published'
                      ? cell.score == null
                        ? '—'
                        : String(cell.score)
                      : t('parent.marks.notPublished')}
                  </Text>
                ))}
              </View>
            </View>
          ))}
        </GlassPanel>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
    flex: 1,
  },
  compareBtn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, minHeight: touch.min },
  compareActive: { fontFamily: fonts.semibold, color: colors.primaryBrand, fontSize: typeScale.caption },
  compareIdle: { fontFamily: fonts.regular, color: colors.textMuted, fontSize: typeScale.caption },
  row: { minHeight: touch.comfort },
  rowPress: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    minHeight: touch.comfort,
  },
  rowLabel: { fontSize: typeScale.input, fontFamily: fonts.regular, color: colors.text, flex: 1 },
  rowLabelActive: { fontSize: typeScale.input, fontFamily: fonts.semibold, color: colors.primaryBrand, flex: 1 },
  chevron: { fontSize: typeScale.title, color: colors.textMuted },
  check: { fontSize: typeScale.input, color: colors.success, fontFamily: fonts.semibold },
  detail: { padding: spacing.lg, gap: spacing.sm },
  detailTitle: { fontFamily: fonts.semibold, fontSize: typeScale.input, color: colors.text },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailSubject: { fontFamily: fonts.regular, fontSize: typeScale.caption, color: colors.text, flex: 1 },
  score: { fontFamily: fonts.semibold, fontSize: typeScale.caption, color: colors.success },
  pending: { fontFamily: fonts.regular, fontSize: typeScale.caption, color: colors.textMuted },
  compareRow: { gap: spacing.sm },
  cellRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  cellScore: { fontFamily: fonts.semibold, fontSize: typeScale.caption, color: colors.success, minWidth: 48 },
});
