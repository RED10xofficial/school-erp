import { useCallback, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { GlassShellFrame } from '../components/GlassShellFrame';
import { MobileAmbientBackground } from '../components/MobileAmbientBackground';
import { TeacherTabBar } from '../components/TeacherTabBar';
import { splitTeacherNav, type TeacherNavId } from '../navigation/teacherNav';
import type { ChatThread, MeUser, TeacherMarksAssignmentSummary } from '../lib/api';
import { ChatListScreen } from './ChatListScreen';
import { ChatThreadScreen } from './ChatThreadScreen';
import { TeacherDashboardScreen } from './TeacherDashboardScreen';
import { TeacherAnnounceComposeScreen } from './TeacherAnnounceComposeScreen';
import { TeacherAnnounceListScreen } from './TeacherAnnounceListScreen';
import { TeacherAttendanceScreen } from './TeacherAttendanceScreen';
import { TeacherMarksAssignmentsScreen } from './TeacherMarksAssignmentsScreen';
import { TeacherMarksClassOverviewScreen } from './TeacherMarksClassOverviewScreen';
import { TeacherMarksExamPickScreen } from './TeacherMarksExamPickScreen';
import { TeacherMarksRosterScreen } from './TeacherMarksRosterScreen';
import { TeacherLeaveScreen } from './TeacherLeaveScreen';
import { TeacherCalendarScreen } from './TeacherCalendarScreen';
import { TeacherMoreScreen } from './TeacherMoreScreen';
import { TeacherOverflowSheet } from './TeacherOverflowSheet';

type TeacherShellProps = {
  user: MeUser;
  onLogout: () => void;
};

type TeacherStack =
  | null
  | 'announce-compose'
  | 'marks-exam-pick'
  | 'marks-roster'
  | 'marks-overview';

export function TeacherShell({ user, onLogout }: TeacherShellProps) {
  const { width: windowWidth } = useWindowDimensions();
  const [nav, setNav] = useState<TeacherNavId>('dashboard');
  const [stack, setStack] = useState<TeacherStack>(null);
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [activeAssignment, setActiveAssignment] = useState<TeacherMarksAssignmentSummary | null>(
    null,
  );
  /** F20 — null = ad-hoc; undefined = not chosen yet */
  const [activeDefinedExamId, setActiveDefinedExamId] = useState<string | null | undefined>(
    undefined,
  );
  const [activeDefinedExamLabel, setActiveDefinedExamLabel] = useState('');
  const [overflowOpen, setOverflowOpen] = useState(false);

  const navSplit = useMemo(() => splitTeacherNav(windowWidth), [windowWidth]);

  const goToNav = useCallback((next: TeacherNavId) => {
    setNav(next);
    setStack(null);
    setActiveThread(null);
    setActiveAssignment(null);
    setActiveDefinedExamId(undefined);
    setActiveDefinedExamLabel('');
  }, []);

  const inThread = nav === 'chat' && activeThread !== null;
  const inStack = stack !== null || inThread;
  const showTabs = !inStack;

  let body = null;

  if (inThread && activeThread) {
    body = (
      <ChatThreadScreen
        thread={activeThread}
        currentUserId={user.id}
        onBack={() => setActiveThread(null)}
      />
    );
  } else if (stack === 'announce-compose') {
    body = (
      <TeacherAnnounceComposeScreen
        onBack={() => setStack(null)}
        onSent={() => setStack(null)}
      />
    );
  } else if (stack === 'marks-exam-pick' && activeAssignment) {
    body = (
      <TeacherMarksExamPickScreen
        assignment={activeAssignment}
        onBack={() => {
          setActiveAssignment(null);
          setActiveDefinedExamId(undefined);
          setActiveDefinedExamLabel('');
          setStack(null);
        }}
        onPick={(definedExamId, label) => {
          setActiveDefinedExamId(definedExamId);
          setActiveDefinedExamLabel(label);
          setStack('marks-roster');
        }}
      />
    );
  } else if (stack === 'marks-roster' && activeAssignment && activeDefinedExamId !== undefined) {
    body = (
      <TeacherMarksRosterScreen
        assignment={activeAssignment}
        definedExamId={activeDefinedExamId}
        definedExamLabel={activeDefinedExamLabel}
        onBack={() => {
          setActiveDefinedExamId(undefined);
          setActiveDefinedExamLabel('');
          setStack('marks-exam-pick');
        }}
      />
    );
  } else if (stack === 'marks-overview') {
    body = <TeacherMarksClassOverviewScreen onBack={() => setStack(null)} />;
  } else if (nav === 'dashboard') {
    body = (
      <TeacherDashboardScreen
        onMarkAttendance={() => goToNav('attendance')}
        onAddAnnouncement={() => setStack('announce-compose')}
        onMessageParents={() => goToNav('chat')}
        onViewStudents={() => goToNav('marks')}
      />
    );
  } else if (nav === 'attendance') {
    body = <TeacherAttendanceScreen />;
  } else if (nav === 'chat') {
    body = (
      <ChatListScreen titleKey="teacher.chat.title" onOpenThread={setActiveThread} />
    );
  } else if (nav === 'calendar') {
    body = <TeacherCalendarScreen />;
  } else if (nav === 'announcements') {
    body = (
      <TeacherAnnounceListScreen onCompose={() => setStack('announce-compose')} />
    );
  } else if (nav === 'marks') {
    body = (
      <TeacherMarksAssignmentsScreen
        onOpenOverview={() => setStack('marks-overview')}
        onOpenRoster={(assignment) => {
          setActiveAssignment(assignment);
          setActiveDefinedExamId(undefined);
          setStack('marks-exam-pick');
        }}
      />
    );
  } else if (nav === 'leave') {
    body = <TeacherLeaveScreen />;
  } else if (nav === 'settings') {
    body = (
      <TeacherMoreScreen
        onOpenAnnouncements={() => goToNav('announcements')}
        onOpenMarks={() => goToNav('marks')}
        onOpenLeave={() => goToNav('leave')}
        onOpenCalendar={() => goToNav('calendar')}
        onLogout={onLogout}
      />
    );
  }

  return (
    <MobileAmbientBackground>
      <GlassShellFrame
        footerFloating
        footer={
          showTabs ? (
            <TeacherTabBar
              width={windowWidth}
              active={nav}
              onChange={goToNav}
              onOverflowPress={() => setOverflowOpen(true)}
            />
          ) : undefined
        }
      >
        {body}
      </GlassShellFrame>

      <TeacherOverflowSheet
        visible={overflowOpen}
        items={navSplit.overflow}
        active={nav}
        onClose={() => setOverflowOpen(false)}
        onSelect={goToNav}
      />
    </MobileAmbientBackground>
  );
}
