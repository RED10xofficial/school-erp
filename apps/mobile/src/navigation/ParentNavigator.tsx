import { useContext, useEffect, type ReactNode } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { invalidateParentData } from '../api/query-client';
import { ActiveChildProvider, useActiveChild, useSelectedChild } from '../providers/ActiveChildProvider';
import { useCurrentUser, useSession } from '../providers/SessionProvider';
import { EventReplyScreen } from '../features/calendar/EventReplyScreen';
import { CertificateFormScreen } from '../features/certificates/CertificateFormScreen';
import { CertificatesScreen } from '../features/certificates/CertificatesScreen';
import { ChatThreadScreen } from '../features/chat/ChatThreadScreen';
import { ChildPickerSheet } from '../features/children/ChildPickerSheet';
import { ReportCardScreen } from '../features/exams/ReportCardScreen';
import { HealthDetailsScreen } from '../features/health/HealthDetailsScreen';
import { MedicineFormScreen } from '../features/health/MedicineFormScreen';
import { PARENT_HELP } from '../features/help/help-topics';
import { HelpScreen } from '../features/help/HelpScreen';
import { SendDocumentScreen } from '../features/documents/SendDocumentScreen';
import { HandInHomeworkScreen } from '../features/homework/HandInHomeworkScreen';
import { StudyMaterialScreen } from '../features/homework/StudyMaterialScreen';
import { LeaveCertificatesScreen } from '../features/leave/LeaveCertificatesScreen';
import { ParentLeaveApplyScreen } from '../features/leave/ParentLeaveApplyScreen';
import { ParentSwitchScreen } from '../features/children/ParentSwitchScreen';
import { NotificationsScreen } from '../features/notifications/NotificationsScreen';
import { TappedAlertContext, usePushRegistration, usePushTaps } from '../features/notifications/usePush';
import { ParentPickupScreen } from '../features/pickup/ParentPickupScreen';
import { AddPickupPersonScreen } from '../features/pickup/AddPickupPersonScreen';
import { PickupPeopleScreen } from '../features/pickup/PickupPeopleScreen';
import { PickupRequestScreen } from '../features/pickup/PickupRequestScreen';
import { CasesScreen } from '../features/cases/CasesScreen';
import { ConcernFormScreen } from '../features/cases/ConcernFormScreen';
import { ReportMessageScreen } from '../features/cases/ReportMessageScreen';
import { DataRequestFormScreen } from '../features/privacy/DataRequestFormScreen';
import { DataRequestsScreen } from '../features/privacy/DataRequestsScreen';
import { MyDataScreen } from '../features/privacy/MyDataScreen';
import { ParentPrivacyScreen } from '../features/privacy/ParentPrivacyScreen';
import { PrivacyNoticeGate } from '../features/privacy/PrivacyNoticeGate';
import { needsPrivacyNotice, useParentPrivacyQuery } from '../features/privacy/useParentPrivacy';
import { GlassBackground } from '../ui/glass/GlassBackground';
import { ParentTabsNavigator } from './ParentTabsNavigator';
import { glassScreenLayout, stackScreenOptions } from './stack-options';
import type { ParentStackParamList, ParentStackScreenProps } from './types';

const Stack = createNativeStackNavigator<ParentStackParamList>();

export function ParentNavigator() {
  return (
    <ActiveChildProvider>
      <TappedAlerts>
        <ParentStack />
      </TappedAlerts>
      <ChildPicker />
    </ActiveChildProvider>
  );
}

function TappedAlerts({ children }: { children: ReactNode }) {
  return <TappedAlertContext.Provider value={usePushTaps()}>{children}</TappedAlertContext.Provider>;
}

function ParentStack() {
  const active = useActiveChild();
  const { status } = active;
  const privacy = useParentPrivacyQuery(active.status === 'ready' ? active.child.student_id : null);
  if (status === 'loading' || (status === 'ready' && privacy.isPending)) return <GlassBackground />;
  // If the check fails (offline) the app still opens: consent on the admission record stands.
  const noticeDue = privacy.data != null && !privacy.data.frozen && needsPrivacyNotice(privacy.data.data);

  return (
    <Stack.Navigator screenOptions={stackScreenOptions} screenLayout={glassScreenLayout}>
      {status === 'select' ? (
        <Stack.Screen name="ChildSelect" component={ChildSelectRoute} options={{ animation: 'fade' }} />
      ) : noticeDue ? (
        <Stack.Screen name="PrivacyNotice" component={PrivacyNoticeRoute} options={{ animation: 'fade' }} />
      ) : (
        <>
          <Stack.Screen name="Tabs" component={TabsRoute} />
          <Stack.Screen name="LeaveApply" component={LeaveApplyRoute} />
          <Stack.Screen name="LeaveCertificates" component={LeaveCertificatesRoute} />
          <Stack.Screen name="SendDocument" component={SendDocumentRoute} />
          <Stack.Screen name="HandInHomework" component={HandInHomeworkRoute} />
          <Stack.Screen name="StudyMaterial" component={StudyMaterialRoute} />
          <Stack.Screen name="Pickup" component={PickupRoute} />
          <Stack.Screen name="PickupPeople" component={PickupPeopleRoute} />
          <Stack.Screen name="AddPickupPerson" component={AddPickupPersonRoute} />
          <Stack.Screen name="PickupRequest" component={PickupRequestRoute} />
          <Stack.Screen name="HealthDetails" component={HealthDetailsRoute} />
          <Stack.Screen name="MedicineForm" component={MedicineFormRoute} />
          <Stack.Screen name="EventReply" component={EventReplyRoute} />
          <Stack.Screen name="ReportCard" component={ReportCardRoute} />
          <Stack.Screen name="ChatThread" component={ChatThreadRoute} />
          <Stack.Screen name="ReportMessage" component={ReportMessageRoute} />
          <Stack.Screen name="Privacy" component={PrivacyRoute} />
          <Stack.Screen name="Notifications" component={NotificationsRoute} />
          <Stack.Screen name="Help" component={HelpRoute} />
          <Stack.Screen name="MyData" component={MyDataRoute} />
        </>
      )}
      {/* Open without a selected child: a paused child cannot be selected. */}
      <Stack.Screen name="DataRequests" component={DataRequestsRoute} />
      <Stack.Screen name="DataRequestNew" component={DataRequestNewRoute} />
      <Stack.Screen name="Cases" component={CasesRoute} />
      <Stack.Screen name="ConcernNew" component={ConcernNewRoute} />
      <Stack.Screen name="Certificates" component={CertificatesRoute} />
      <Stack.Screen name="CertificateNew" component={CertificateNewRoute} />
    </Stack.Navigator>
  );
}

function ChildPicker() {
  const { pickerOpen, setPickerOpen, searchEnabled, applyChild } = useActiveChild();
  return (
    <ChildPickerSheet
      visible={pickerOpen}
      searchEnabled={searchEnabled}
      onClose={() => setPickerOpen(false)}
      onSelected={applyChild}
    />
  );
}

function ChildSelectRoute({ navigation }: ParentStackScreenProps<'ChildSelect'>) {
  const { searchEnabled, applyChild } = useActiveChild();
  const { signOut } = useSession();
  return (
    <ParentSwitchScreen
      searchEnabled={searchEnabled}
      onSelected={applyChild}
      onOpenDataRequests={() => navigation.navigate('DataRequests')}
      onOpenCertificates={() => navigation.navigate('Certificates')}
      onOpenCases={() => navigation.navigate('Cases')}
      onLogout={() => void signOut()}
    />
  );
}

const TAB_OF_ALERT = {
  attendance: 'Attendance',
  bus: 'Bus',
  health: 'Health',
  events: 'Calendar',
  meetings: 'Meetings',
  chat: 'Chat',
  homework: 'Homework',
  diary: 'Diary',
  documents: 'Documents',
  emergency: 'Home',
  home: 'Home',
} as const;

/** Alerts start here, once a child is chosen and the privacy notice is settled. */
function TabsRoute({ navigation }: ParentStackScreenProps<'Tabs'>) {
  usePushRegistration();
  const { screen, clear } = useContext(TappedAlertContext);
  useEffect(() => {
    if (!screen) return;
    // Next tick: a move made while these screens are first mounting is lost.
    const timer = setTimeout(() => {
      clear();
      if (screen === 'requests') navigation.navigate('DataRequests');
      else if (screen === 'certificates') navigation.navigate('Certificates');
      else if (screen === 'cases') navigation.navigate('Cases');
      else if (screen === 'materials') navigation.navigate('StudyMaterial');
      else navigation.popTo('Tabs', { screen: TAB_OF_ALERT[screen] });
    }, 0);
    return () => clearTimeout(timer);
  }, [screen, clear, navigation]);
  return <ParentTabsNavigator />;
}

function HelpRoute({ navigation }: ParentStackScreenProps<'Help'>) {
  return (
    <HelpScreen
      topics={PARENT_HELP}
      onBack={navigation.goBack}
      onOpen={({ tab, page }) => {
        if (page) navigation.navigate(page);
        else if (tab) navigation.popTo('Tabs', { screen: tab });
      }}
      onWriteOffice={() => navigation.navigate('Cases')}
    />
  );
}

function NotificationsRoute({ navigation }: ParentStackScreenProps<'Notifications'>) {
  return <NotificationsScreen onBack={navigation.goBack} />;
}

function PrivacyNoticeRoute() {
  const child = useSelectedChild();
  const { data } = useParentPrivacyQuery(child.student_id);
  return data && !data.frozen ? <PrivacyNoticeGate key={child.student_id} view={data.data} /> : null;
}

function PrivacyRoute({ navigation }: ParentStackScreenProps<'Privacy'>) {
  const child = useSelectedChild();
  return (
    <ParentPrivacyScreen
      studentId={child.student_id}
      onBack={navigation.goBack}
      onOpenMyData={() => navigation.navigate('MyData')}
      onOpenRequests={() => navigation.navigate('DataRequests')}
    />
  );
}

function MyDataRoute({ navigation }: ParentStackScreenProps<'MyData'>) {
  const child = useSelectedChild();
  return (
    <MyDataScreen
      studentId={child.student_id}
      onBack={navigation.goBack}
      onAskCorrection={() => navigation.navigate('DataRequestNew')}
    />
  );
}

function DataRequestsRoute({ navigation }: ParentStackScreenProps<'DataRequests'>) {
  return <DataRequestsScreen onBack={navigation.goBack} onNew={() => navigation.navigate('DataRequestNew')} />;
}

function DataRequestNewRoute({ navigation }: ParentStackScreenProps<'DataRequestNew'>) {
  return <DataRequestFormScreen onBack={navigation.goBack} onSent={() => navigation.popTo('DataRequests')} />;
}

function CasesRoute({ navigation }: ParentStackScreenProps<'Cases'>) {
  return <CasesScreen role="parent" onBack={navigation.goBack} onNew={() => navigation.navigate('ConcernNew')} />;
}

function ConcernNewRoute({ navigation }: ParentStackScreenProps<'ConcernNew'>) {
  return <ConcernFormScreen onBack={navigation.goBack} onSent={() => navigation.popTo('Cases')} />;
}

function ReportMessageRoute({ navigation, route }: ParentStackScreenProps<'ReportMessage'>) {
  return (
    <ReportMessageScreen
      role="parent"
      message={route.params.message}
      onBack={navigation.goBack}
      onSent={() => navigation.replace('Cases')}
    />
  );
}

function CertificatesRoute({ navigation }: ParentStackScreenProps<'Certificates'>) {
  return <CertificatesScreen onBack={navigation.goBack} onNew={() => navigation.navigate('CertificateNew')} />;
}

function CertificateNewRoute({ navigation }: ParentStackScreenProps<'CertificateNew'>) {
  return <CertificateFormScreen onBack={navigation.goBack} onSent={() => navigation.popTo('Certificates')} />;
}

function LeaveApplyRoute({ navigation, route }: ParentStackScreenProps<'LeaveApply'>) {
  const child = useSelectedChild();
  return (
    <ParentLeaveApplyScreen
      editApplication={route.params?.application ?? null}
      initialStartDate={route.params?.prefill?.start}
      initialEndDate={route.params?.prefill?.end}
      onBack={navigation.goBack}
      onSaved={() => {
        invalidateParentData(child.student_id);
        navigation.navigate('Tabs', { screen: 'Leave' });
      }}
    />
  );
}

function LeaveCertificatesRoute({ navigation, route }: ParentStackScreenProps<'LeaveCertificates'>) {
  const child = useSelectedChild();
  return (
    <LeaveCertificatesScreen
      application={route.params.application}
      onBack={navigation.goBack}
      onSaved={() => {
        invalidateParentData(child.student_id);
        navigation.goBack();
      }}
    />
  );
}

function SendDocumentRoute({ navigation, route }: ParentStackScreenProps<'SendDocument'>) {
  const child = useSelectedChild();
  return (
    <SendDocumentScreen
      document={route.params.document}
      onBack={navigation.goBack}
      onSent={() => {
        invalidateParentData(child.student_id);
        navigation.goBack();
      }}
    />
  );
}

function HandInHomeworkRoute({ navigation, route }: ParentStackScreenProps<'HandInHomework'>) {
  const child = useSelectedChild();
  return (
    <HandInHomeworkScreen
      homework={route.params.homework}
      onBack={navigation.goBack}
      onSent={() => {
        invalidateParentData(child.student_id);
        navigation.goBack();
      }}
    />
  );
}

function StudyMaterialRoute({ navigation }: ParentStackScreenProps<'StudyMaterial'>) {
  return <StudyMaterialScreen onBack={navigation.goBack} />;
}

function PickupRoute({ navigation }: ParentStackScreenProps<'Pickup'>) {
  const child = useSelectedChild();
  return (
    <ParentPickupScreen
      key={child.student_id}
      studentId={child.student_id}
      onBack={navigation.goBack}
      onAsk={({ today, last_date }) => navigation.navigate('PickupRequest', { today, lastDate: last_date })}
      onOpenPeople={() => navigation.navigate('PickupPeople')}
    />
  );
}

function PickupPeopleRoute({ navigation }: ParentStackScreenProps<'PickupPeople'>) {
  const child = useSelectedChild();
  return (
    <PickupPeopleScreen
      key={child.student_id}
      studentId={child.student_id}
      onBack={navigation.goBack}
      onAdd={() => navigation.navigate('AddPickupPerson')}
    />
  );
}

function AddPickupPersonRoute({ navigation }: ParentStackScreenProps<'AddPickupPerson'>) {
  const child = useSelectedChild();
  return (
    <AddPickupPersonScreen
      onBack={navigation.goBack}
      onSaved={() => {
        invalidateParentData(child.student_id);
        navigation.goBack();
      }}
    />
  );
}

function PickupRequestRoute({ navigation, route }: ParentStackScreenProps<'PickupRequest'>) {
  const child = useSelectedChild();
  return (
    <PickupRequestScreen
      {...route.params}
      onBack={navigation.goBack}
      onSent={() => {
        invalidateParentData(child.student_id);
        navigation.goBack();
      }}
    />
  );
}

function HealthDetailsRoute({ navigation, route }: ParentStackScreenProps<'HealthDetails'>) {
  const child = useSelectedChild();
  return (
    <HealthDetailsScreen
      {...route.params}
      onBack={navigation.goBack}
      onSaved={() => {
        invalidateParentData(child.student_id);
        navigation.goBack();
      }}
    />
  );
}

function MedicineFormRoute({ navigation, route }: ParentStackScreenProps<'MedicineForm'>) {
  const child = useSelectedChild();
  return (
    <MedicineFormScreen
      {...route.params}
      onBack={navigation.goBack}
      onSent={() => {
        invalidateParentData(child.student_id);
        navigation.goBack();
      }}
    />
  );
}

function EventReplyRoute({ navigation, route }: ParentStackScreenProps<'EventReply'>) {
  return <EventReplyScreen eventId={route.params.eventId} onBack={navigation.goBack} onSent={navigation.goBack} />;
}

function ReportCardRoute({ navigation, route }: ParentStackScreenProps<'ReportCard'>) {
  return <ReportCardScreen card={route.params.card} onBack={navigation.goBack} />;
}

function ChatThreadRoute({ navigation, route }: ParentStackScreenProps<'ChatThread'>) {
  const user = useCurrentUser();
  return (
    <ChatThreadScreen
      thread={route.params.thread}
      currentUserId={user.id}
      onBack={navigation.goBack}
      onReport={(message) => navigation.navigate('ReportMessage', { message })}
    />
  );
}
