import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { useSession } from '../providers/SessionProvider';
import { ChatListScreen } from '../features/chat/ChatListScreen';
import { TeacherAnnounceListScreen } from '../features/announcements/TeacherAnnounceListScreen';
import { TeacherAttendanceScreen } from '../features/attendance/TeacherAttendanceScreen';
import { TeacherCalendarScreen } from '../features/calendar/TeacherCalendarScreen';
import { TeacherDashboardScreen } from '../features/dashboard/TeacherDashboardScreen';
import { TeacherHealthScreen } from '../features/health/TeacherHealthScreen';
import { TeacherDiaryClassesScreen } from '../features/diary/TeacherDiaryClassesScreen';
import { TeacherHomeworkClassesScreen } from '../features/homework/TeacherHomeworkClassesScreen';
import { TeacherLeaveScreen } from '../features/leave/TeacherLeaveScreen';
import { TeacherMarksAssignmentsScreen } from '../features/marks/TeacherMarksAssignmentsScreen';
import { TeacherMeetingsScreen } from '../features/meetings/TeacherMeetingsScreen';
import { TeacherMoreScreen } from '../features/settings/TeacherMoreScreen';
import { CoversScreen } from '../features/staff-leave/CoversScreen';
import { OwnLeaveScreen } from '../features/staff-leave/OwnLeaveScreen';
import { TeacherTimetableScreen } from '../features/timetable/TeacherTimetableScreen';
import { GlassTabBar } from '../ui/glass/GlassTabBar';
import { TEACHER_TABS } from './tabs';
import type { TeacherTabParamList, TeacherTabScreenProps } from './types';

const Tab = createBottomTabNavigator<TeacherTabParamList>();

export function TeacherTabsNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <GlassTabBar {...props} items={TEACHER_TABS} i18nScope="teacher" />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
    >
      <Tab.Screen name="Dashboard" component={DashboardRoute} />
      <Tab.Screen name="Attendance" component={TeacherAttendanceScreen} />
      <Tab.Screen name="Chat" component={ChatRoute} />
      <Tab.Screen name="Calendar" component={CalendarRoute} />
      <Tab.Screen name="Announcements" component={AnnouncementsRoute} />
      <Tab.Screen name="Timetable" component={TeacherTimetableScreen} />
      <Tab.Screen name="Diary" component={DiaryRoute} />
      <Tab.Screen name="Homework" component={HomeworkRoute} />
      <Tab.Screen name="Meetings" component={MeetingsRoute} />
      <Tab.Screen name="Marks" component={MarksRoute} />
      <Tab.Screen name="Leave" component={TeacherLeaveScreen} />
      <Tab.Screen name="Health" component={TeacherHealthScreen} />
      <Tab.Screen name="Covers" component={CoversRoute} />
      <Tab.Screen name="OwnLeave" component={OwnLeaveRoute} />
      <Tab.Screen name="Settings" component={SettingsRoute} />
    </Tab.Navigator>
  );
}

function DashboardRoute({ navigation }: TeacherTabScreenProps<'Dashboard'>) {
  return (
    <TeacherDashboardScreen
      onMarkAttendance={() => navigation.navigate('Attendance')}
      onAddAnnouncement={() => navigation.navigate('AnnounceCompose')}
      onMessageParents={() => navigation.navigate('Chat')}
      onViewStudents={() => navigation.navigate('Marks')}
      onOpenTimetable={() => navigation.navigate('Timetable')}
    />
  );
}

function ChatRoute({ navigation }: TeacherTabScreenProps<'Chat'>) {
  return (
    <ChatListScreen
      titleKey="teacher.chat.title"
      onOpenThread={(thread) => navigation.navigate('ChatThread', { thread })}
    />
  );
}

function CalendarRoute({ navigation }: TeacherTabScreenProps<'Calendar'>) {
  return (
    <TeacherCalendarScreen
      onOpenReplies={({ id, title }) => navigation.navigate('EventReplies', { eventId: id, title })}
    />
  );
}

function AnnouncementsRoute({ navigation }: TeacherTabScreenProps<'Announcements'>) {
  return <TeacherAnnounceListScreen onCompose={() => navigation.navigate('AnnounceCompose')} />;
}

function DiaryRoute({ navigation }: TeacherTabScreenProps<'Diary'>) {
  return <TeacherDiaryClassesScreen onOpen={(place) => navigation.navigate('DiaryClass', { place })} />;
}

function HomeworkRoute({ navigation }: TeacherTabScreenProps<'Homework'>) {
  return (
    <TeacherHomeworkClassesScreen
      onOpen={(klass) => navigation.navigate('HomeworkList', { klass })}
      onOpenMissed={() => navigation.navigate('HomeworkMissed')}
    />
  );
}

function MeetingsRoute({ navigation }: TeacherTabScreenProps<'Meetings'>) {
  return <TeacherMeetingsScreen onOpen={(meeting) => navigation.navigate('MeetingSlots', { meeting })} />;
}

function MarksRoute({ navigation }: TeacherTabScreenProps<'Marks'>) {
  return (
    <TeacherMarksAssignmentsScreen
      onOpenOverview={() => navigation.navigate('MarksOverview')}
      onOpenOtherGrades={() => navigation.navigate('OtherGradesExamPick')}
      onOpenRoster={(assignment) => navigation.navigate('MarksExamPick', { assignment })}
    />
  );
}

function CoversRoute({ navigation }: TeacherTabScreenProps<'Covers'>) {
  return <CoversScreen onOpenClass={(divisionId) => navigation.navigate('CoverClass', { divisionId })} />;
}

function OwnLeaveRoute({ navigation }: TeacherTabScreenProps<'OwnLeave'>) {
  return (
    <OwnLeaveScreen
      onApply={({ today, max_days }) => navigation.navigate('OwnLeaveForm', { today, maxDays: max_days })}
    />
  );
}

function SettingsRoute({ navigation }: TeacherTabScreenProps<'Settings'>) {
  const { signOut } = useSession();
  return (
    <TeacherMoreScreen
      onOpenAnnouncements={() => navigation.navigate('Announcements')}
      onOpenMarks={() => navigation.navigate('Marks')}
      onOpenLeave={() => navigation.navigate('Leave')}
      onOpenCalendar={() => navigation.navigate('Calendar')}
      onOpenCases={() => navigation.navigate('Cases')}
      onOpenNotifications={() => navigation.navigate('Notifications')}
      onOpenHelp={() => navigation.navigate('Help')}
      onLogout={signOut}
    />
  );
}
