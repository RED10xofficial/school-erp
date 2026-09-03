import { useCallback } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DashboardAnnouncementsCard } from '../components/dashboard/DashboardAnnouncementsCard';
import {
  DashboardActivitiesCard,
  DashboardChartsRow,
  DashboardRankCard,
} from '../components/dashboard/DashboardInfoCards';
import { DashboardQuickNav } from '../components/dashboard/DashboardQuickNav';
import { DashboardStatRow } from '../components/dashboard/DashboardStatRow';
import { ParentHomeHero } from '../components/ParentHomeHero';
import { ParentHomeSkeleton } from '../components/ParentScreenSkeletons';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { DashboardShell } from '../lib/api';
import { getDashboardMobile } from '../lib/api';
import { parentCacheKey } from '../lib/screen-cache';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, spacing } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentHomeScreenProps = {
  studentId?: string;
  active?: boolean;
  multiChild?: boolean;
  onOpenAttendance?: () => void;
  onOpenAnnouncements?: () => void;
  onOpenMarks?: () => void;
  onOpenCalendar?: () => void;
  onOpenFees?: () => void;
  onSwitchChild?: () => void;
};

export function ParentHomeScreen({
  studentId,
  active = true,
  onOpenAttendance,
  onOpenAnnouncements,
  onOpenMarks,
  onOpenCalendar,
  onOpenFees,
}: ParentHomeScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const fetcher = useCallback(async (): Promise<DashboardShell> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');
    const dash = await getDashboardMobile(token);
    if (!dash.ok) throw new Error('dash');
    return dash.body as DashboardShell;
  }, []);

  const { data: dashboard, loading, refreshing, error, refresh } = useCachedFetch({
    cacheKey: parentCacheKey('home', studentId),
    fetcher,
    active,
    enabled: Boolean(studentId),
  });

  if (loading) {
    return (
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scroll,
          {
            ...glassScrollInsets(),
            paddingTop: Math.max(insets.top, spacing.md) + spacing.lg,
          },
        ]}
      >
        <ParentHomeSkeleton />
      </ScrollView>
    );
  }

  if (error || !dashboard) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{t('parent.error.load')}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={[
        styles.scroll,
        {
          ...glassScrollInsets(),
          paddingTop: Math.max(insets.top, spacing.md) + spacing.lg,
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.primaryAccent}
          colors={[colors.primaryAccent]}
        />
      }
    >
      <ParentHomeHero
        studentName={dashboard.student.display_name}
        greetingSubtextMl={dashboard.greeting_subtext_ml}
      />

      <DashboardStatRow
        stats={dashboard.stats}
        onPressMarks={onOpenMarks}
        onPressAttendance={onOpenAttendance}
      />

      <DashboardChartsRow
        subjectPerformance={dashboard.subject_performance}
        recentTests={dashboard.recent_tests}
      />

      <View style={styles.infoRow}>
        <DashboardRankCard rank={dashboard.rank} />
        <DashboardActivitiesCard activities={dashboard.activities} />
      </View>

      <DashboardAnnouncementsCard
        items={dashboard.announcements}
        onViewAll={onOpenAnnouncements}
        onItemPress={onOpenAnnouncements}
      />

      <DashboardQuickNav
        onTimetable={onOpenCalendar}
        onHomework={onOpenMarks}
        onFees={onOpenFees}
      />
      <View style={styles.scrollSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1, backgroundColor: 'transparent' },
  scroll: { gap: spacing.md },
  scrollSpacer: { height: spacing.lg },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  error: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
});
