import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { getTeacherMarksClassOverviewMobile } from '../../api/marks';
import type { TeacherMarksClassOverview } from '../../api/marks';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type TeacherMarksClassOverviewScreenProps = {
  onBack: () => void;
};

export function TeacherMarksClassOverviewScreen({ onBack }: TeacherMarksClassOverviewScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<TeacherMarksClassOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setForbidden(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.marks.error.load'));
      return false;
    }
    const result = await getTeacherMarksClassOverviewMobile(token);
    if (result.status === 403) {
      setForbidden(true);
      setData(null);
      return true;
    }
    if (!result.ok) {
      setError(t('teacher.marks.error.load'));
      return false;
    }
    setData(result.body as TeacherMarksClassOverview);
    return true;
  }, [t]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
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
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{t('teacher.marks.overviewTitle')}</Text>

          <GlassCard style={styles.banner}>
            <Text style={styles.warningText}>{t('teacher.marks.overviewReadOnly')}</Text>
          </GlassCard>

          {error ? (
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
            <Text style={styles.empty}>{t('teacher.marks.overviewForbidden')}</Text>
          ) : !data || data.students.length === 0 ? (
            <Text style={styles.empty}>{t('teacher.marks.overviewEmpty')}</Text>
          ) : (
            data.students.map((student) => (
              <GlassCard key={student.student_id} style={styles.card}>
                <Text style={styles.name}>{student.display_name}</Text>
                {student.cells.map((cell) => {
                  const subject =
                    data.subjects.find((s) => s.subject_id === cell.subject_id)?.subject_name ??
                    cell.subject_id;
                  const published = cell.status === 'published';
                  return (
                    <View key={`${student.student_id}-${cell.subject_id}`} style={styles.cell}>
                      <Text style={styles.subject}>{subject}</Text>
                      <Text style={[styles.cellMeta, published ? styles.published : styles.draft]}>
                        {published
                          ? cell.score == null
                            ? t('teacher.marks.published')
                            : String(cell.score)
                          : t('teacher.marks.draft')}
                      </Text>
                    </View>
                  );
                })}
              </GlassCard>
            ))
          )}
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
  card: { padding: spacing.lg, gap: spacing.sm },
  name: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  cell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: touch.min,
  },
  subject: {
    flex: 1,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  cellMeta: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    fontVariant: ['tabular-nums'],
  },
  draft: { color: colors.warning },
  published: { color: colors.success },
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
