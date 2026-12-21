import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import { getDashboardMobile, type DashboardShell } from '../../api/parent';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Screen } from '../../ui/layout/Screen';
import { Section } from '../../ui/layout/Section';
import { ParentHomeSkeleton } from '../../ui/ParentScreenSkeletons';
import { DashboardAnnouncementsCard } from './DashboardAnnouncementsCard';
import { DashboardActivitiesCard, DashboardChartsRow, DashboardRankCard } from './DashboardInfoCards';
import { DashboardQuickNav } from './DashboardQuickNav';
import { DashboardStatRow } from './DashboardStatRow';
import { ParentHomeHero } from './ParentHomeHero';
import { TodayBriefing } from './TodayBriefing';

type ParentHomeScreenProps = {
  studentId: string;
  multiChild?: boolean;
  onOpenAttendance?: () => void;
  onOpenAnnouncements?: () => void;
  onOpenMarks?: () => void;
  onOpenCalendar?: () => void;
  onOpenFees?: () => void;
  onSwitchChild?: () => void;
};

/** Parent home: the active child's day at a glance, then term performance and school news. */
export function ParentHomeScreen({
  studentId,
  multiChild = false,
  onOpenAttendance,
  onOpenAnnouncements,
  onOpenMarks,
  onOpenCalendar,
  onOpenFees,
  onSwitchChild,
}: ParentHomeScreenProps) {
  const { t } = useTranslation();
  const { data: dashboard, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.home(studentId),
    queryFn: () => callAuthed<DashboardShell>(getDashboardMobile),
  });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <AsyncState
        loading={loading}
        error={error || !dashboard}
        errorMessage={t('parent.error.load')}
        onRetry={refresh}
        skeleton={<ParentHomeSkeleton />}
      >
        {dashboard ? (
          <>
            <ParentHomeHero
              child={dashboard.student}
              greetingSubtextMl={dashboard.greeting_subtext_ml}
              onSwitchChild={multiChild ? onSwitchChild : undefined}
            />
            <TodayBriefing briefing={dashboard.briefing} onOpenAttendance={onOpenAttendance} onOpenMarks={onOpenMarks} />
            <Section title={t('parent.dashboard.achievement')}>
              <DashboardStatRow stats={dashboard.stats} onPressMarks={onOpenMarks} onPressAttendance={onOpenAttendance} />
              <DashboardRankCard rank={dashboard.rank} />
              <DashboardChartsRow subjectPerformance={dashboard.subject_performance} recentTests={dashboard.recent_tests} />
            </Section>
            <DashboardAnnouncementsCard
              items={dashboard.announcements}
              onViewAll={onOpenAnnouncements}
              onItemPress={onOpenAnnouncements}
            />
            <DashboardActivitiesCard activities={dashboard.activities} />
            <DashboardQuickNav onTimetable={onOpenCalendar} onHomework={onOpenMarks} onFees={onOpenFees} />
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}
