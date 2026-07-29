import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import type { TeacherMarksAssignmentSummary } from '../lib/api';
import {
  getTeacherMarksClassOverviewMobile,
  listTeacherMarksAssignmentsMobile,
} from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherMarksAssignmentsScreenProps = {
  onBack: () => void;
  onOpenRoster: (assignment: TeacherMarksAssignmentSummary) => void;
  onOpenOverview: () => void;
};

export function TeacherMarksAssignmentsScreen({
  onBack,
  onOpenRoster,
  onOpenOverview,
}: TeacherMarksAssignmentsScreenProps) {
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
      <Pressable
        onPress={onBack}
        style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        accessibilityRole="button"
        accessibilityLabel={t('teacher.marks.back')}
        hitSlop={12}
      >
        <Text style={styles.back}>{t('teacher.marks.back')}</Text>
      </Pressable>

      <ScrollView
        contentContainerStyle={[
          glassScrollInsets({ tabBar: true, logout: false }),
          styles.scroll,
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />
        }
      >
        <Text style={styles.title}>{t('teacher.marks.title')}</Text>

        {/* AC-4: ClassTeacher overview entry */}
        {showOverview ? (
          <GlassPressable
            haptic="light"
            onPress={onOpenOverview}
            accessibilityRole="button"
            accessibilityLabel={t('teacher.marks.overviewTitle')}
          >
            <GlassPanel style={styles.row}>
              <Text style={styles.rowLabel}>{t('teacher.marks.overviewTitle')}</Text>
              <Text style={styles.chevron}>›</Text>
            </GlassPanel>
          </GlassPressable>
        ) : null}

        {loading ? (
          <ActivityIndicator
            color={colors.primary}
            accessibilityLabel={t('teacher.marks.loading')}
          />
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : items.length === 0 ? (
          /* AC-8: no TeachingAssignment */
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{t('teacher.marks.notAssigned')}</Text>
          </View>
        ) : (
          items.map((row) => {
            const mixed = row.draft_count > 0 && row.published_count > 0;
            const badge =
              row.draft_count > 0
                ? t('teacher.marks.draftBadge', { count: row.draft_count })
                : t('teacher.marks.published');
            return (
              <GlassPressable
                key={row.assignment_id}
                haptic="light"
                onPress={() => onOpenRoster(row)}
                accessibilityRole="button"
                accessibilityLabel={row.subject_name}
              >
                <GlassPanel style={styles.row}>
                  <View style={styles.rowText}>
                    <Text style={styles.rowLabel}>{row.subject_name}</Text>
                    {/* AC-6: published vs draft labels */}
                    <Text style={[styles.meta, mixed ? styles.metaMixed : undefined]}>
                      {badge}
                      {mixed ? ` · ${t('teacher.marks.publishedCount', { count: row.published_count })}` : null}
                    </Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </GlassPanel>
              </GlassPressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.comfort,
    minWidth: touch.min,
    justifyContent: 'center',
    zIndex: 2,
  },
  back: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
  scroll: { gap: spacing.md },
  title: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    minHeight: touch.comfort,
    gap: spacing.sm,
  },
  rowText: { flex: 1, gap: spacing.sm },
  rowLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  meta: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.warningOnDark,
  },
  metaMixed: { color: colors.profileSheetMuted },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  empty: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  error: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.errorOnDark,
  },
  banner: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningOnDarkBg,
  },
  bannerText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warningOnDark,
  },
});
