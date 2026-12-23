import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { invalidateParentData } from '../api/query-client';
import { ActiveChildProvider, useActiveChild, useSelectedChild } from '../providers/ActiveChildProvider';
import { useCurrentUser } from '../providers/SessionProvider';
import { ChatThreadScreen } from '../features/chat/ChatThreadScreen';
import { ChildPickerSheet } from '../features/children/ChildPickerSheet';
import { ParentLeaveApplyScreen } from '../features/leave/ParentLeaveApplyScreen';
import { ParentSwitchScreen } from '../features/children/ParentSwitchScreen';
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
      <ParentStack />
      <ChildPicker />
    </ActiveChildProvider>
  );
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
          <Stack.Screen name="Tabs" component={ParentTabsNavigator} />
          <Stack.Screen name="LeaveApply" component={LeaveApplyRoute} />
          <Stack.Screen name="ChatThread" component={ChatThreadRoute} />
          <Stack.Screen name="Privacy" component={PrivacyRoute} />
        </>
      )}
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

function ChildSelectRoute() {
  const { searchEnabled, applyChild } = useActiveChild();
  return <ParentSwitchScreen searchEnabled={searchEnabled} onSelected={applyChild} />;
}

function PrivacyNoticeRoute() {
  const child = useSelectedChild();
  const { data } = useParentPrivacyQuery(child.student_id);
  return data && !data.frozen ? <PrivacyNoticeGate key={child.student_id} view={data.data} /> : null;
}

function PrivacyRoute({ navigation }: ParentStackScreenProps<'Privacy'>) {
  const child = useSelectedChild();
  return <ParentPrivacyScreen studentId={child.student_id} onBack={navigation.goBack} />;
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

function ChatThreadRoute({ navigation, route }: ParentStackScreenProps<'ChatThread'>) {
  const user = useCurrentUser();
  return <ChatThreadScreen thread={route.params.thread} currentUserId={user.id} onBack={navigation.goBack} />;
}
