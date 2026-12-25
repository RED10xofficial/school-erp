import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { listTeacherDefinedExamsMobile } from '../../api/marks';
import type { DefinedExam } from '../../api/marks';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type TeacherMarksExamPickScreenProps = {
  title: string;
  subtitle: string;
  onBack: () => void;
  onPick: (definedExamId: string, label: string) => void;
  /** Marks outside an exam. Left out where an exam is needed. */
  onPickAdhoc?: (label: string) => void;
};

export function TeacherMarksExamPickScreen({
  title,
  subtitle,
  onBack,
  onPick,
  onPickAdhoc,
}: TeacherMarksExamPickScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [catalog, setCatalog] = useState<DefinedExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.marks.error.load'));
      return;
    }
    const result = await listTeacherDefinedExamsMobile(token);
    if (!result.ok) {
      setError(t('teacher.marks.error.load'));
      return;
    }
    const page = result.body as { data?: DefinedExam[] };
    setCatalog(page.data ?? []);
  }, [t]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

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
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>

          {error ? (
            <GlassCard style={styles.banner}>
              <Text style={styles.errorText}>{error}</Text>
            </GlassCard>
          ) : null}

          {loading ? (
            <ActivityIndicator color={colors.brandText} accessibilityLabel={t('teacher.marks.loading')} />
          ) : (
            <>
              {catalog.map((exam) => (
                <GlassCard key={exam.id} style={styles.row}>
                  <GlassPressable
                    haptic="light"
                    onPress={() => onPick(exam.id, exam.name)}
                    accessibilityRole="button"
                    accessibilityLabel={exam.name}
                    style={styles.rowPress}
                  >
                    <Text style={styles.rowLabel}>{exam.name}</Text>
                    <Text style={styles.chevron}>›</Text>
                  </GlassPressable>
                </GlassCard>
              ))}
              {onPickAdhoc ? (
                <GlassCard style={styles.row}>
                  <GlassPressable
                    haptic="light"
                    onPress={() => onPickAdhoc(t('teacher.marks.examPick.adhoc'))}
                    accessibilityRole="button"
                    accessibilityLabel={t('teacher.marks.examPick.adhoc')}
                    style={styles.rowPress}
                  >
                    <Text style={styles.rowLabel}>{t('teacher.marks.examPick.adhoc')}</Text>
                    <Text style={styles.chevron}>›</Text>
                  </GlassPressable>
                </GlassCard>
              ) : catalog.length === 0 && !error ? (
                <GlassCard style={styles.banner}>
                  <Text style={styles.subtitle}>{t('teacher.otherGrades.noExams')}</Text>
                </GlassCard>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  root: { flex: 1 },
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
  subtitle: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  banner: { padding: spacing.md },
  errorText: { color: colors.error, fontFamily: fonts.regular },
  row: { minHeight: touch.comfort },
  rowPress: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    minHeight: touch.comfort,
  },
  rowLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
    flex: 1,
  },
  chevron: {
    fontSize: typeScale.title,
    color: colors.textMuted,
  },
}));
