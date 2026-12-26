import { useTranslation } from 'react-i18next';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { queryClient } from '../api/query-client';
import { teacherKeys } from '../api/query-keys';
import { useCurrentUser } from '../providers/SessionProvider';
import { CasesScreen } from '../features/cases/CasesScreen';
import { ReportMessageScreen } from '../features/cases/ReportMessageScreen';
import { ChatThreadScreen } from '../features/chat/ChatThreadScreen';
import { TeacherAnnounceComposeScreen } from '../features/announcements/TeacherAnnounceComposeScreen';
import { TeacherAttendanceScreen } from '../features/attendance/TeacherAttendanceScreen';
import { EventRepliesScreen } from '../features/calendar/EventRepliesScreen';
import { TEACHER_HELP } from '../features/help/help-topics';
import { HelpScreen } from '../features/help/HelpScreen';
import { TeacherHomeworkCheckScreen } from '../features/homework/TeacherHomeworkCheckScreen';
import { TeacherHomeworkFormScreen } from '../features/homework/TeacherHomeworkFormScreen';
import { TeacherDiaryScreen } from '../features/diary/TeacherDiaryScreen';
import { TeacherHomeworkListScreen } from '../features/homework/TeacherHomeworkListScreen';
import { TeacherHomeworkMissedScreen } from '../features/homework/TeacherHomeworkMissedScreen';
import { TeacherMaterialFormScreen } from '../features/homework/TeacherMaterialFormScreen';
import { TeacherAiScreen } from '../features/ai/TeacherAiScreen';
import { TeacherMaterialsScreen } from '../features/homework/TeacherMaterialsScreen';
import { TeacherMarksClassOverviewScreen } from '../features/marks/TeacherMarksClassOverviewScreen';
import { TeacherMarksExamPickScreen } from '../features/marks/TeacherMarksExamPickScreen';
import { TeacherMarksRosterScreen } from '../features/marks/TeacherMarksRosterScreen';
import { TeacherMarksSheetScreen } from '../features/marks/TeacherMarksSheetScreen';
import { TeacherOtherGradesScreen } from '../features/marks/TeacherOtherGradesScreen';
import { TeacherMeetingOutcomeScreen } from '../features/meetings/TeacherMeetingOutcomeScreen';
import { TeacherMeetingScreen } from '../features/meetings/TeacherMeetingScreen';
import { TeacherNotificationsScreen } from '../features/notifications/TeacherNotificationsScreen';
import { usePushRegistration, useTeacherPushTaps } from '../features/notifications/usePush';
import { CoverClassScreen } from '../features/staff-leave/CoverClassScreen';
import { OwnLeaveFormScreen } from '../features/staff-leave/OwnLeaveFormScreen';
import { glassScreenLayout, stackScreenOptions } from './stack-options';
import { TeacherTabsNavigator } from './TeacherTabsNavigator';
import type { TeacherStackParamList, TeacherStackScreenProps } from './types';

const Stack = createNativeStackNavigator<TeacherStackParamList>();

export function TeacherNavigator() {
  return (
    <Stack.Navigator screenOptions={stackScreenOptions} screenLayout={glassScreenLayout}>
      <Stack.Screen name="Tabs" component={TabsRoute} />
      <Stack.Screen name="AnnounceCompose" component={AnnounceComposeRoute} />
      <Stack.Screen name="DiaryClass" component={DiaryClassRoute} />
      <Stack.Screen name="HomeworkList" component={HomeworkListRoute} />
      <Stack.Screen name="HomeworkForm" component={HomeworkFormRoute} />
      <Stack.Screen name="HomeworkCheck" component={HomeworkCheckRoute} />
      <Stack.Screen name="HomeworkMissed" component={HomeworkMissedRoute} />
      <Stack.Screen name="Materials" component={MaterialsRoute} />
      <Stack.Screen name="AiHelp" component={AiHelpRoute} />
      <Stack.Screen name="MaterialForm" component={MaterialFormRoute} />
      <Stack.Screen name="MeetingSlots" component={MeetingSlotsRoute} />
      <Stack.Screen name="MeetingOutcome" component={MeetingOutcomeRoute} />
      <Stack.Screen name="MarksExamPick" component={MarksExamPickRoute} />
      <Stack.Screen name="MarksRoster" component={MarksRosterRoute} />
      <Stack.Screen name="MarksSheet" component={MarksSheetRoute} />
      <Stack.Screen name="OtherGradesExamPick" component={OtherGradesExamPickRoute} />
      <Stack.Screen name="OtherGrades" component={OtherGradesRoute} />
      <Stack.Screen name="MarksOverview" component={MarksOverviewRoute} />
      <Stack.Screen name="CoverClass" component={CoverClassRoute} />
      <Stack.Screen name="CoverAttendance" component={CoverAttendanceRoute} />
      <Stack.Screen name="EventReplies" component={EventRepliesRoute} />
      <Stack.Screen name="OwnLeaveForm" component={OwnLeaveFormRoute} />
      <Stack.Screen name="Notifications" component={NotificationsRoute} />
      <Stack.Screen name="Help" component={HelpRoute} />
      <Stack.Screen name="ChatThread" component={ChatThreadRoute} />
      <Stack.Screen name="ReportMessage" component={ReportMessageRoute} />
      <Stack.Screen name="Cases" component={CasesRoute} />
    </Stack.Navigator>
  );
}

function TabsRoute({ navigation }: TeacherStackScreenProps<'Tabs'>) {
  usePushRegistration('teacher');
  useTeacherPushTaps(() => navigation.popTo('Tabs', { screen: 'Chat' }));
  return <TeacherTabsNavigator />;
}

function HelpRoute({ navigation }: TeacherStackScreenProps<'Help'>) {
  return (
    <HelpScreen
      topics={TEACHER_HELP}
      onBack={navigation.goBack}
      onOpen={({ tab, page }) => {
        if (page) navigation.navigate(page);
        else if (tab) navigation.popTo('Tabs', { screen: tab });
      }}
    />
  );
}

function NotificationsRoute({ navigation }: TeacherStackScreenProps<'Notifications'>) {
  return <TeacherNotificationsScreen onBack={navigation.goBack} />;
}

function CasesRoute({ navigation }: TeacherStackScreenProps<'Cases'>) {
  return <CasesScreen role="teacher" onBack={navigation.goBack} />;
}

function ReportMessageRoute({ navigation, route }: TeacherStackScreenProps<'ReportMessage'>) {
  return (
    <ReportMessageScreen
      role="teacher"
      message={route.params.message}
      onBack={navigation.goBack}
      onSent={() => navigation.replace('Cases')}
    />
  );
}

function AnnounceComposeRoute({ navigation }: TeacherStackScreenProps<'AnnounceCompose'>) {
  return <TeacherAnnounceComposeScreen onBack={navigation.goBack} onSent={navigation.goBack} />;
}

function DiaryClassRoute({ navigation, route }: TeacherStackScreenProps<'DiaryClass'>) {
  return <TeacherDiaryScreen place={route.params.place} onBack={navigation.goBack} />;
}

function HomeworkListRoute({ navigation, route }: TeacherStackScreenProps<'HomeworkList'>) {
  const { klass } = route.params;
  return (
    <TeacherHomeworkListScreen
      klass={klass}
      onBack={navigation.goBack}
      onAdd={() => navigation.navigate('HomeworkForm', { klass })}
      onOpenMaterials={() => navigation.navigate('Materials', { klass })}
      onOpenAi={() => navigation.navigate('AiHelp', { klass })}
      onOpen={(homework) => navigation.navigate('HomeworkCheck', { klass, homeworkId: homework.id })}
    />
  );
}

function HomeworkFormRoute({ navigation, route }: TeacherStackScreenProps<'HomeworkForm'>) {
  const { klass, homework } = route.params;
  return (
    <TeacherHomeworkFormScreen
      klass={klass}
      homework={homework}
      onDone={navigation.goBack}
      onRemoved={() => navigation.popTo('HomeworkList', { klass })}
    />
  );
}

function HomeworkCheckRoute({ navigation, route }: TeacherStackScreenProps<'HomeworkCheck'>) {
  const { klass, homeworkId } = route.params;
  return (
    <TeacherHomeworkCheckScreen
      klass={klass}
      homeworkId={homeworkId}
      onBack={navigation.goBack}
      onEdit={(homework) => navigation.navigate('HomeworkForm', { klass, homework })}
    />
  );
}

function HomeworkMissedRoute({ navigation }: TeacherStackScreenProps<'HomeworkMissed'>) {
  return <TeacherHomeworkMissedScreen onBack={navigation.goBack} />;
}

function MaterialsRoute({ navigation, route }: TeacherStackScreenProps<'Materials'>) {
  const { klass } = route.params;
  return (
    <TeacherMaterialsScreen
      klass={klass}
      onBack={navigation.goBack}
      onAdd={() => navigation.navigate('MaterialForm', { klass })}
    />
  );
}

function AiHelpRoute({ navigation, route }: TeacherStackScreenProps<'AiHelp'>) {
  return <TeacherAiScreen klass={route.params.klass} onBack={navigation.goBack} />;
}

function MaterialFormRoute({ navigation, route }: TeacherStackScreenProps<'MaterialForm'>) {
  return <TeacherMaterialFormScreen klass={route.params.klass} onDone={navigation.goBack} />;
}

function MeetingSlotsRoute({ navigation, route }: TeacherStackScreenProps<'MeetingSlots'>) {
  const { meeting } = route.params;
  return (
    <TeacherMeetingScreen
      meeting={meeting}
      onBack={navigation.goBack}
      onRecord={(booking) => navigation.navigate('MeetingOutcome', { meeting, booking })}
    />
  );
}

function MeetingOutcomeRoute({ navigation, route }: TeacherStackScreenProps<'MeetingOutcome'>) {
  return <TeacherMeetingOutcomeScreen {...route.params} onDone={navigation.goBack} />;
}

function MarksExamPickRoute({ navigation, route }: TeacherStackScreenProps<'MarksExamPick'>) {
  const { t } = useTranslation();
  const { assignment } = route.params;
  const open = (definedExamId: string | null, definedExamLabel: string) =>
    navigation.navigate('MarksRoster', { assignment, definedExamId, definedExamLabel });
  return (
    <TeacherMarksExamPickScreen
      title={`${assignment.subject_name}, ${assignment.class_label}`}
      subtitle={t('teacher.marks.examPick.title')}
      onBack={navigation.goBack}
      onPick={open}
      onPickAdhoc={(label) => open(null, label)}
    />
  );
}

function MarksRosterRoute({ navigation, route }: TeacherStackScreenProps<'MarksRoster'>) {
  const { savedAt, ...params } = route.params;
  return (
    <TeacherMarksRosterScreen
      key={savedAt}
      {...params}
      onBack={navigation.goBack}
      onOpenSheet={() => navigation.navigate('MarksSheet', params)}
    />
  );
}

function MarksSheetRoute({ navigation, route }: TeacherStackScreenProps<'MarksSheet'>) {
  return (
    <TeacherMarksSheetScreen
      {...route.params}
      onBack={navigation.goBack}
      onSaved={() => navigation.popTo('MarksRoster', { ...route.params, savedAt: Date.now() })}
    />
  );
}

function OtherGradesExamPickRoute({ navigation }: TeacherStackScreenProps<'OtherGradesExamPick'>) {
  const { t } = useTranslation();
  return (
    <TeacherMarksExamPickScreen
      title={t('teacher.otherGrades.title')}
      subtitle={t('teacher.otherGrades.pick')}
      onBack={navigation.goBack}
      onPick={(examId) => navigation.navigate('OtherGrades', { examId })}
    />
  );
}

function OtherGradesRoute({ navigation, route }: TeacherStackScreenProps<'OtherGrades'>) {
  return <TeacherOtherGradesScreen {...route.params} onBack={navigation.goBack} />;
}

function MarksOverviewRoute({ navigation }: TeacherStackScreenProps<'MarksOverview'>) {
  return <TeacherMarksClassOverviewScreen onBack={navigation.goBack} />;
}

function CoverClassRoute({ navigation, route }: TeacherStackScreenProps<'CoverClass'>) {
  const { divisionId } = route.params;
  return (
    <CoverClassScreen
      divisionId={divisionId}
      onBack={navigation.goBack}
      onTakeAttendance={(date) => navigation.navigate('CoverAttendance', { divisionId, date })}
    />
  );
}

function CoverAttendanceRoute({ navigation, route }: TeacherStackScreenProps<'CoverAttendance'>) {
  return <TeacherAttendanceScreen cover={{ ...route.params, onBack: navigation.goBack }} />;
}

function EventRepliesRoute({ navigation, route }: TeacherStackScreenProps<'EventReplies'>) {
  return <EventRepliesScreen {...route.params} onBack={navigation.goBack} />;
}

function OwnLeaveFormRoute({ navigation, route }: TeacherStackScreenProps<'OwnLeaveForm'>) {
  return (
    <OwnLeaveFormScreen
      {...route.params}
      onBack={navigation.goBack}
      onSent={() => {
        void queryClient.invalidateQueries({ queryKey: teacherKeys.ownLeave() });
        navigation.goBack();
      }}
    />
  );
}

function ChatThreadRoute({ navigation, route }: TeacherStackScreenProps<'ChatThread'>) {
  const user = useCurrentUser();
  return (
    <ChatThreadScreen
      thread={route.params.thread}
      currentUserId={user.id}
      canDraft
      onBack={navigation.goBack}
      onReport={(message) => navigation.navigate('ReportMessage', { message })}
    />
  );
}
