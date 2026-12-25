import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmergencyNotice } from '../emergency/EmergencyNotice';
import { CoverNotice } from '../staff-leave/CoverNotice';
import { TeacherDashboardHero } from './TeacherDashboardHero';
import { TeacherDashboardSections } from './TeacherDashboardSections';
import { ParentHomeSkeleton } from '../../ui/ParentScreenSkeletons';
import { getTeacherDashboardMobile } from '../../api/teacher';
import type { TeacherDashboard } from '../../api/teacher';


import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

// F26 screen: AC-1 AC-2 AC-3 AC-4 AC-5 AC-6 AC-7 AC-8 AC-9 AC-11 AC-12

type TeacherDashboardScreenProps = {
  onMarkAttendance?: () => void;
  onAddAnnouncement?: () => void;
  onMessageParents?: () => void;
  onViewStudents?: () => void;
  onOpenTimetable?: () => void;
};

export function TeacherDashboardScreen({
  onMarkAttendance,
  onAddAnnouncement,
  onMessageParents,
  onViewStudents,
  onOpenTimetable,
}: TeacherDashboardScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [divisionId, setDivisionId] = useState<string | undefined>(undefined);

  const { data: dashboard, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.dashboard(divisionId),
    queryFn: () => callAuthed<TeacherDashboard>((token) => getTeacherDashboardMobile(token, divisionId)),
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
          onRefresh={() => {
            void queryClient.invalidateQueries({ queryKey: teacherKeys.covers() });
            refresh();
          }}
          tintColor={colors.primaryAccent}
          colors={[colors.primaryAccent]}
        />
      }
    >
      <TeacherDashboardHero roleLabel={roleLabel} />
      <EmergencyNotice />
      <CoverNotice />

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
        onOpenTimetable={onOpenTimetable}
      />

      <View style={styles.scrollSpacer} />
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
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
}));
