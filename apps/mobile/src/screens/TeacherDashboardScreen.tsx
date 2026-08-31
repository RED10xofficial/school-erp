import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TeacherDashboardHero } from '../components/teacher-dashboard/TeacherDashboardHero';
import { TeacherDashboardSections } from '../components/teacher-dashboard/TeacherDashboardSections';
import { ParentHomeSkeleton } from '../components/ParentScreenSkeletons';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { TeacherDashboard } from '../lib/api';
import { getTeacherDashboardMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { teacherCacheKey } from '../lib/screen-cache';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, spacing } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherDashboardScreenProps = {
  onMarkAttendance?: () => void;
  onAddAnnouncement?: () => void;
  onMessageParents?: () => void;
  onViewStudents?: () => void;
};

export function TeacherDashboardScreen({
  onMarkAttendance,
  onAddAnnouncement,
  onMessageParents,
  onViewStudents,
}: TeacherDashboardScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [divisionId, setDivisionId] = useState<string | undefined>(undefined);

  const fetcher = useCallback(async (): Promise<TeacherDashboard> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');
    const res = await getTeacherDashboardMobile(token, divisionId);
    if (!res.ok) throw new Error('dash');
    return res.body as TeacherDashboard;
  }, [divisionId]);

  const { data: dashboard, loading, refreshing, error, refresh } = useCachedFetch({
    cacheKey: teacherCacheKey('home', divisionId),
    fetcher,
    active: true,
  });

  if (loading && !dashboard) {
    return (
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scroll,
          { ...glassScrollInsets(), paddingTop: Math.max(insets.top, spacing.md) + spacing.lg },
        ]}
      >
        <ParentHomeSkeleton />
      </ScrollView>
    );
  }

  if (error || !dashboard) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{t('teacher.dashboard.error.load')}</Text>
      </View>
    );
  }

  const activeClass = dashboard.classes.find(
    (item) => item.division_id === dashboard.active_division_id,
  );
  const roleLabel =
    activeClass?.role === 'main'
      ? t('teacher.dashboard.roleMain', {
          class: `${activeClass.class_name} ${activeClass.division_name}`,
        })
      : (activeClass?.label ?? dashboard.teacher.role_label);

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={[
        styles.scroll,
        { ...glassScrollInsets(), paddingTop: Math.max(insets.top, spacing.md) + spacing.lg },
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
      <TeacherDashboardHero
        teacherName={dashboard.teacher.display_name}
        roleLabel={roleLabel}
      />

      <TeacherDashboardSections
        classes={dashboard.classes}
        activeDivisionId={dashboard.active_division_id}
        overview={dashboard.overview}
        attendanceSummary={dashboard.attendance_summary}
        subjectPerformance={dashboard.subject_performance}
        recentAssessments={dashboard.recent_assessments}
        studentsAttention={dashboard.students_attention}
        schedule={dashboard.schedule}
        announcements={dashboard.announcements}
        onSelectClass={setDivisionId}
        onMarkAttendance={onMarkAttendance}
        onAddAnnouncement={onAddAnnouncement}
        onMessageParents={onMessageParents}
        onViewStudents={onViewStudents}
      />

      <View style={styles.scrollSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1, backgroundColor: 'transparent' },
  scroll: { gap: spacing.md, paddingHorizontal: spacing.md },
  scrollSpacer: { height: spacing.lg },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  error: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
});
