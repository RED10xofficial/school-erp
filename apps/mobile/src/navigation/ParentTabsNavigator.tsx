import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useActiveChild, useSelectedChild } from '../providers/ActiveChildProvider';
import { useSession } from '../providers/SessionProvider';
import { ParentAiScreen } from '../features/ai/ParentAiScreen';
import { ParentAttendanceScreen } from '../features/attendance/ParentAttendanceScreen';
import { ParentCalendarScreen } from '../features/calendar/ParentCalendarScreen';
import { ParentBusScreen } from '../features/bus/ParentBusScreen';
import { ParentChatListScreen } from '../features/chat/ParentChatListScreen';
import { ParentFeesScreen } from '../features/fees/ParentFeesScreen';
import { DocumentsScreen } from '../features/documents/DocumentsScreen';
import { ParentDiaryScreen } from '../features/diary/ParentDiaryScreen';
import { ParentHomeworkScreen } from '../features/homework/ParentHomeworkScreen';
import { ParentHomeScreen } from '../features/dashboard/ParentHomeScreen';
import { ParentInboxScreen } from '../features/inbox/ParentInboxScreen';
import { ParentHealthScreen } from '../features/health/ParentHealthScreen';
import { ParentLeaveListScreen } from '../features/leave/ParentLeaveListScreen';
import { ParentMarksScreen } from '../features/marks/ParentMarksScreen';
import { ParentMeetingsScreen } from '../features/meetings/ParentMeetingsScreen';
import { ParentMoreScreen } from '../features/settings/ParentMoreScreen';
import { ParentServicesScreen } from '../features/services/ParentServicesScreen';
import { ParentTimetableScreen } from '../features/timetable/ParentTimetableScreen';
import { GlassTabBar } from '../ui/glass/GlassTabBar';
import { PARENT_TABS } from './tabs';
import type { ParentTabParamList, ParentTabScreenProps } from './types';

const Tab = createBottomTabNavigator<ParentTabParamList>();

export function ParentTabsNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <GlassTabBar {...props} items={PARENT_TABS} i18nScope="parent" />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
    >
      <Tab.Screen name="Home" component={HomeRoute} />
      <Tab.Screen name="Inbox" component={InboxRoute} />
      <Tab.Screen name="Chat" component={ChatRoute} />
      <Tab.Screen name="Calendar" component={CalendarRoute} />
      <Tab.Screen name="Services" component={ServicesRoute} />
      <Tab.Screen name="Attendance" component={AttendanceRoute} />
      <Tab.Screen name="Timetable" component={TimetableRoute} />
      <Tab.Screen name="Diary" component={DiaryRoute} />
      <Tab.Screen name="Homework" component={HomeworkRoute} />
      <Tab.Screen name="Meetings" component={MeetingsRoute} />
      <Tab.Screen name="Marks" component={MarksRoute} />
      <Tab.Screen name="Leave" component={LeaveRoute} />
      <Tab.Screen name="Health" component={HealthRoute} />
      <Tab.Screen name="Documents" component={DocumentsRoute} />
      <Tab.Screen name="Fees" component={FeesRoute} />
      <Tab.Screen name="Bus" component={BusRoute} />
      <Tab.Screen name="Ai" component={AiRoute} />
      <Tab.Screen name="Settings" component={SettingsRoute} />
    </Tab.Navigator>
  );
}

function HomeRoute({ navigation }: ParentTabScreenProps<'Home'>) {
  const child = useSelectedChild();
  const { multiChild, setPickerOpen } = useActiveChild();
  return (
    <ParentHomeScreen
      studentId={child.student_id}
      multiChild={multiChild}
      onOpenAttendance={() => navigation.navigate('Attendance')}
      onOpenInbox={() => navigation.navigate('Inbox')}
      onOpenToday={(target) => navigation.navigate(target)}
      onOpenHomework={() => navigation.navigate('Homework')}
      onOpenMarks={() => navigation.navigate('Marks')}
      onOpenTimetable={() => navigation.navigate('Timetable')}
      onOpenFees={() => navigation.navigate('Fees')}
      onOpenAi={() => navigation.navigate('Ai')}
      onAnswerEvent={(event) => navigation.navigate('EventReply', { eventId: event.id })}
      onSwitchChild={() => setPickerOpen(true)}
    />
  );
}

function ChatRoute({ navigation }: ParentTabScreenProps<'Chat'>) {
  const child = useSelectedChild();
  return (
    <ParentChatListScreen
      studentId={child.student_id}
      onOpenThread={(thread) => navigation.navigate('ChatThread', { thread })}
    />
  );
}

function CalendarRoute({ navigation }: ParentTabScreenProps<'Calendar'>) {
  const child = useSelectedChild();
  return (
    <ParentCalendarScreen
      studentId={child.student_id}
      onAnswer={(event) => navigation.navigate('EventReply', { eventId: event.id })}
    />
  );
}

function FeesRoute() {
  const child = useSelectedChild();
  return <ParentFeesScreen studentId={child.student_id} />;
}

function BusRoute() {
  const child = useSelectedChild();
  return <ParentBusScreen studentId={child.student_id} />;
}

function AiRoute() {
  const child = useSelectedChild();
  // Keyed: one child's reply must never stay on screen for another.
  return <ParentAiScreen key={child.student_id} studentId={child.student_id} />;
}

function ServicesRoute() {
  const child = useSelectedChild();
  return <ParentServicesScreen studentId={child.student_id} />;
}

function AttendanceRoute({ navigation }: ParentTabScreenProps<'Attendance'>) {
  const child = useSelectedChild();
  return (
    <ParentAttendanceScreen
      child={child}
      studentId={child.student_id}
      onApplyLeave={(start, end) => navigation.navigate('LeaveApply', { prefill: { start, end } })}
      onOpenPickup={() => navigation.navigate('Pickup')}
    />
  );
}

function InboxRoute({ navigation }: ParentTabScreenProps<'Inbox'>) {
  const child = useSelectedChild();
  return (
    <ParentInboxScreen
      key={child.student_id}
      studentId={child.student_id}
      onOpen={(target) => navigation.navigate(target)}
    />
  );
}

function TimetableRoute() {
  const child = useSelectedChild();
  return <ParentTimetableScreen key={child.student_id} studentId={child.student_id} />;
}

function DiaryRoute() {
  const child = useSelectedChild();
  return <ParentDiaryScreen studentId={child.student_id} />;
}

function DocumentsRoute({ navigation }: ParentTabScreenProps<'Documents'>) {
  const child = useSelectedChild();
  return (
    <DocumentsScreen
      key={child.student_id}
      studentId={child.student_id}
      onSend={(document) => navigation.navigate('SendDocument', { document })}
    />
  );
}

function HomeworkRoute({ navigation }: ParentTabScreenProps<'Homework'>) {
  const child = useSelectedChild();
  return (
    <ParentHomeworkScreen
      studentId={child.student_id}
      onHandIn={(homework) => navigation.navigate('HandInHomework', { homework })}
      onOpenMaterials={() => navigation.navigate('StudyMaterial')}
    />
  );
}

function MeetingsRoute() {
  const child = useSelectedChild();
  return <ParentMeetingsScreen key={child.student_id} studentId={child.student_id} />;
}

function MarksRoute({ navigation }: ParentTabScreenProps<'Marks'>) {
  const child = useSelectedChild();
  return (
    <ParentMarksScreen
      studentId={child.student_id}
      onOpenReportCard={(card) => navigation.navigate('ReportCard', { card })}
    />
  );
}

function LeaveRoute({ navigation }: ParentTabScreenProps<'Leave'>) {
  const child = useSelectedChild();
  return (
    <ParentLeaveListScreen
      studentId={child.student_id}
      onApply={() => navigation.navigate('LeaveApply')}
      onEdit={(application) => navigation.navigate('LeaveApply', { application })}
      onCertificates={(application) => navigation.navigate('LeaveCertificates', { application })}
    />
  );
}

function HealthRoute({ navigation }: ParentTabScreenProps<'Health'>) {
  const child = useSelectedChild();
  return (
    <ParentHealthScreen
      key={child.student_id}
      studentId={child.student_id}
      onEditDetails={({ profile }) => navigation.navigate('HealthDetails', { profile })}
      onAddMedicine={({ today, last_start, max_days }) =>
        navigation.navigate('MedicineForm', { today, lastStart: last_start, maxDays: max_days })
      }
    />
  );
}

function SettingsRoute({ navigation }: ParentTabScreenProps<'Settings'>) {
  const { signOut } = useSession();
  return (
    <ParentMoreScreen
      onLogout={signOut}
      onOpenInbox={() => navigation.navigate('Inbox')}
      onOpenLeave={() => navigation.navigate('Leave')}
      onOpenCalendar={() => navigation.navigate('Calendar')}
      onOpenServices={() => navigation.navigate('Services')}
      onOpenCertificates={() => navigation.navigate('Certificates')}
      onOpenCases={() => navigation.navigate('Cases')}
      onOpenNotifications={() => navigation.navigate('Notifications')}
      onOpenHelp={() => navigation.navigate('Help')}
      onOpenPrivacy={() => navigation.navigate('Privacy')}
    />
  );
}
