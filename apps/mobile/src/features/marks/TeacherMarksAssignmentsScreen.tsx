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
import { getTeacherMarksClassOverviewMobile, listTeacherMarksAssignmentsMobile } from '../../api/marks';
import type { TeacherMarksAssignmentSummary } from '../../api/marks';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type TeacherMarksAssignmentsScreenProps = {
  onBack?: () => void;
  onOpenRoster: (assignment: TeacherMarksAssignmentSummary) => void;
  onOpenOverview: () => void;
  onOpenOtherGrades: () => void;
};

export function TeacherMarksAssignmentsScreen({
  onBack,
  onOpenRoster,
  onOpenOverview,
  onOpenOtherGrades,
}: TeacherMarksAssignmentsScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<TeacherMarksAssignmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOverview, setShowOverview] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.marks.error.load'));
      return false;
    }
    const [assignments, overview] = await Promise.all([
      listTeacherMarksAssignmentsMobile(token),
      getTeacherMarksClassOverviewMobile(token),
    ]);
    setShowOverview(overview.ok);
    if (!assignments.ok) {
      setError(t('teacher.marks.error.load'));
      setItems([]);
      return false;
    }
    const page = assignments.body as { data?: TeacherMarksAssignmentSummary[] };
    setItems(page.data ?? []);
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
      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('teacher.marks.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('teacher.marks.back')}</Text>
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
            onRefresh={() => void handleRefresh()}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={[styles.stack, !onBack && { paddingTop: insets.top + spacing.md }]}>
          <Text style={styles.title}>{t('teacher.marks.title')}</Text>

          {error ? (
            <GlassCard style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </GlassCard>
          ) : null}

          {showOverview
            ? (
                [
                  ['teacher.marks.overviewTitle', onOpenOverview],
                  ['teacher.otherGrades.title', onOpenOtherGrades],
                ] as const
              ).map(([label, open]) => (
                <GlassCard key={label} style={styles.row}>
                  <GlassPressable
                    haptic="light"
                    onPress={open}
                    accessibilityRole="button"
                    accessibilityLabel={t(label)}
                    style={styles.rowHit}
                  >
                    <Text style={styles.rowLabel}>{t(label)}</Text>
                    <Text style={styles.chevron}>›</Text>
                  </GlassPressable>
                </GlassCard>
              ))
            : null}

          {loading ? (
            <ActivityIndicator
              color={colors.brandText}
              style={styles.loader}
              accessibilityLabel={t('teacher.marks.loading')}
            />
          ) : items.length === 0 ? (
            <GlassCard style={styles.banner}>
              <Text style={styles.warningText}>{t('teacher.marks.notAssigned')}</Text>
            </GlassCard>
          ) : (
            items.map((row) => {
              const mixed = row.draft_count > 0 && row.published_count > 0;
              const badge =
                row.draft_count > 0
                  ? t('teacher.marks.draftBadge', { count: row.draft_count })
                  : t(row.published_count > 0 ? 'teacher.marks.published' : 'teacher.marks.noneYet');
              return (
                <GlassCard key={row.assignment_id} style={styles.row}>
                  <GlassPressable
                    haptic="light"
                    onPress={() => onOpenRoster(row)}
                    accessibilityRole="button"
                    accessibilityLabel={`${row.subject_name}, ${row.class_label}`}
                    style={styles.rowHit}
                  >
                    <View style={styles.rowText}>
                      <Text style={styles.rowLabel}>{`${row.subject_name}, ${row.class_label}`}</Text>
                      <Text style={[styles.meta, mixed ? styles.metaMixed : undefined]}>
                        {badge}
                        {mixed
                          ? ` · ${t('teacher.marks.publishedCount', { count: row.published_count })}`
                          : null}
                      </Text>
                    </View>
                    <Text style={styles.chevron}>›</Text>
                  </GlassPressable>
                </GlassCard>
              );
            })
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
  row: { padding: 0, overflow: 'hidden' },
  rowHit: {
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
  meta: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.warning,
  },
  metaMixed: { color: colors.textMuted },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.textMuted,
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
