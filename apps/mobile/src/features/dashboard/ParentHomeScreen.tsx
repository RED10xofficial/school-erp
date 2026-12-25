import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import { getDashboardMobile, type DashboardShell } from '../../api/parent';
import { invalidateParentData } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Screen } from '../../ui/layout/Screen';
import { ParentHomeSkeleton } from '../../ui/ParentScreenSkeletons';
import { LowAttendanceNotice } from '../attendance/LowAttendanceNotice';
import type { CalendarEvent } from '../../api/calendar';
import { EventNews } from '../calendar/EventNews';
import { EmergencyNotice } from '../emergency/EmergencyNotice';
import { SickRoomNotice } from '../health/SickRoomNotice';
import { ClassChangesNotice } from '../staff-leave/ClassChangesNotice';
import { AiRobotLauncher, ROBOT_SCROLL_ROOM } from '../ai/AiRobotLauncher';
import { useRobotClosed } from '../ai/robot-visibility';
import { CARD_GAP } from './dashboard-theme';
import { DashboardAnnouncementsCard } from './DashboardAnnouncementsCard';
import { DashboardActivitiesCard, DashboardMarksSection } from './DashboardInfoCards';
import { DashboardQuickNav } from './DashboardQuickNav';
import { ParentHomeHero } from './ParentHomeHero';
import { StudentReportCard } from './StudentReportCard';
import { TodayCard } from './TodayCard';
import type { TodayTarget } from './today-rows';

type ParentHomeScreenProps = {
  studentId: string;
  multiChild?: boolean;
  onOpenAttendance?: () => void;
  onOpenInbox?: () => void;
  onOpenToday: (target: TodayTarget) => void;
  onOpenHomework?: () => void;
  onOpenMarks?: () => void;
  onOpenTimetable?: () => void;
  onOpenFees?: () => void;
  onOpenAi: () => void;
  onAnswerEvent: (event: CalendarEvent) => void;
  onSwitchChild?: () => void;
};

/** Student dashboard: report card, today (F48), shortcuts, marks, activities and school news. */
export function ParentHomeScreen({
  studentId,
  multiChild = false,
  onOpenAttendance,
  onOpenInbox,
  onOpenToday,
  onOpenHomework,
  onOpenMarks,
  onOpenTimetable,
  onOpenFees,
  onOpenAi,
  onAnswerEvent,
  onSwitchChild,
}: ParentHomeScreenProps) {
  const { t } = useTranslation();
  const robotClosed = useRobotClosed();
  const {
    data: dashboard,
    loading,
    refreshing,
    error,
    refresh,
  } = useRefreshableQuery({
    queryKey: parentKeys.home(studentId),
    queryFn: () => callAuthed<DashboardShell>(getDashboardMobile),
  });
  /** The notices on this page have their own data; a pull must bring those up to date too. */
  const refreshAll = () => {
    void invalidateParentData(studentId);
    refresh();
  };

  return (
    <View style={styles.root}>
      <Screen refreshing={refreshing} onRefresh={refreshAll} contentStyle={styles.board}>
        <AsyncState
          loading={loading}
          error={error || !dashboard}
          errorMessage={t('parent.error.load')}
          onRetry={refresh}
          skeleton={<ParentHomeSkeleton />}
        >
          {dashboard ? (
            <>
              <ParentHomeHero />
              <StudentReportCard
                key={studentId}
                child={dashboard.student}
                briefing={dashboard.briefing}
                stats={dashboard.stats}
                onSwitchChild={multiChild ? onSwitchChild : undefined}
                onPressMarks={onOpenMarks}
                onPressAttendance={onOpenAttendance}
              />
              <EmergencyNotice />
              <SickRoomNotice studentId={studentId} />
              <TodayCard studentId={studentId} onOpen={onOpenToday} />
              <LowAttendanceNotice studentId={studentId} />
              <ClassChangesNotice studentId={studentId} todayOnly />
              <EventNews studentId={studentId} onAnswer={onAnswerEvent} />
              <DashboardQuickNav
                onTimetable={onOpenTimetable}
                onHomework={onOpenHomework}
                onFees={onOpenFees}
              />
              <DashboardMarksSection
                subjectPerformance={dashboard.subject_performance}
                recentTests={dashboard.recent_tests}
                rank={dashboard.rank}
                onPressMarks={onOpenMarks}
              />
              <DashboardActivitiesCard activities={dashboard.activities} />
              <DashboardAnnouncementsCard
                items={dashboard.announcements}
                onViewAll={onOpenInbox}
                onItemPress={onOpenInbox}
              />
              {robotClosed === false ? <View style={styles.robotRoom} /> : null}
            </>
          ) : null}
        </AsyncState>
      </Screen>
      {robotClosed === null ? null : <AiRobotLauncher closed={robotClosed} onOpen={onOpenAi} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  board: { gap: CARD_GAP },
  robotRoom: { height: ROBOT_SCROLL_ROOM },
});
