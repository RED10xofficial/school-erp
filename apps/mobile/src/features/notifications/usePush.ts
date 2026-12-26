import { useQuery } from '@tanstack/react-query';
import { createContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import { listChildrenMobile, setActiveChildMobile, type LinkedChildrenPage } from '../../api/parent';
import {
  getPushSettingsMobile,
  registerPushDeviceMobile,
  type AlertKind,
  type PushRole,
  type PushSettings,
} from '../../api/push';
import { invalidateParentData, queryClient } from '../../api/query-client';
import { parentKeys, teacherKeys } from '../../api/query-keys';
import {
  askPushPermission,
  getPushPermission,
  getPushToken,
  markPushAsked,
  notifications,
  wasPushAsked,
} from '../../lib/push';
import { useActiveChild } from '../../providers/ActiveChildProvider';
import { refreshEmergencies } from '../emergency/useEmergencies';

const PERMISSION_KEY = ['push-permission'];

export function usePushSettings(role: PushRole = 'parent') {
  return useQuery({
    queryKey: role === 'teacher' ? teacherKeys.notifications() : parentKeys.notifications(),
    queryFn: () => callAuthed<PushSettings>((token) => getPushSettingsMobile(token, role)),
  });
}

/** Read again when the app returns, as it can be changed in the phone's settings. */
export function usePushPermission() {
  return useQuery({ queryKey: PERMISSION_KEY, queryFn: getPushPermission, staleTime: 0 }).data ?? null;
}

export async function turnOnPush(channelName: string): Promise<void> {
  queryClient.setQueryData(PERMISSION_KEY, await askPushPermission(channelName));
}

/** Keeps this phone registered while the person is signed in, and explains and asks once. */
export function usePushRegistration(role: PushRole = 'parent') {
  const { t, i18n } = useTranslation();
  const available = usePushSettings(role).data?.available ?? false;
  const permission = usePushPermission();
  const language = i18n.language === 'ml' ? 'ml' : 'en';

  useEffect(() => {
    if (!available || permission !== 'granted') return;
    void getPushToken().then((token) =>
      // A failure is not shown: the app registers again the next time it opens.
      token ? callAuthed((auth) => registerPushDeviceMobile(auth, { token, language }, role)).catch(() => {}) : null,
    );
  }, [available, permission, language, role]);

  useEffect(() => {
    if (!available || permission !== 'ask') return;
    void wasPushAsked().then((asked) => {
      if (asked) return;
      void markPushAsked();
      const body = role === 'teacher' ? t('teacher.notifications.ask.body') : t('parent.notifications.ask.body');
      Alert.alert(t('parent.notifications.ask.title'), body, [
        { text: t('parent.notifications.ask.later'), style: 'cancel' },
        {
          text: t('parent.notifications.ask.allow'),
          onPress: () => void turnOnPush(t('parent.notifications.title')),
        },
      ]);
    });
    // Asked once per install, so a language change must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, permission]);
}

type AlertScreen = AlertKind | 'materials' | 'meetings' | 'diary' | 'documents' | 'certificates' | 'cases' | 'emergency' | 'home';
const SCREENS: AlertScreen[] = [
  'attendance',
  'bus',
  'requests',
  'health',
  'events',
  'meetings',
  'certificates',
  'cases',
  'chat',
  'homework',
  'materials',
  'diary',
  'documents',
  'emergency',
  'home',
];
/** These pages show every child of the parent, also one who cannot be selected. */
const WITHOUT_CHILD: AlertScreen[] = ['requests', 'certificates', 'cases', 'emergency', 'home'];

type TappedAlert = { screen: AlertScreen | null; clear: () => void };

export const TappedAlertContext = createContext<TappedAlert>({ screen: null, clear: () => {} });

/**
 * Handles a tapped alert: selects the child it is about, then holds the screen to open. It is held
 * because the screens are taken down while the newly selected child loads.
 */
export function usePushTaps(): TappedAlert {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [screen, setScreen] = useState<AlertScreen | null>(null);
  const active = useActiveChild();
  const childId = active.status === 'ready' ? active.child.student_id : null;

  async function handle(alert: Record<string, unknown>) {
    const target = SCREENS.find((s) => s === alert.screen);
    if (!target) return;
    const studentId = alert.student_id;
    // Meant for a teacher who is using the app as a parent now.
    if (target === 'chat' && studentId === undefined) return;
    if (!WITHOUT_CHILD.includes(target) && typeof studentId === 'string' && studentId !== childId) {
      const page = await callAuthed<LinkedChildrenPage>(listChildrenMobile);
      const child = page.items.find((item) => item.student_id === studentId);
      // Not one of this account's children (any more): opening another child's page would mislead.
      if (!child) return;
      await callAuthed((token) => setActiveChildMobile(token, child.student_id));
      active.applyChild(child);
    } else {
      void invalidateParentData();
    }
    setScreen(target);
  }

  useEffect(() => {
    // A tap can start the app: wait for the last child, or it would replace the one chosen here.
    if (!data || active.status === 'loading') return;
    setData(null);
    // Offline: the app is open on its last screen, which is all we can do.
    handle(data).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, active.status]);

  usePushEvents(setData);

  return useMemo(() => ({ screen, clear: () => setScreen(null) }), [screen]);
}

/** F45 — a teacher's alerts: only a chat message has a page of its own. */
export function useTeacherPushTaps(openChat: () => void) {
  usePushEvents((data) => {
    // One about a child is for this person as a parent.
    if (data?.screen !== 'chat' || data.student_id !== undefined) return;
    // Next tick: a move made while the screens are first mounting is lost.
    setTimeout(openChat, 0);
  });
}

function usePushEvents(onTapped: (data: Record<string, unknown> | null) => void) {
  const latest = useRef(onTapped);
  useEffect(() => {
    latest.current = onTapped;
  });

  useEffect(() => {
    if (!notifications) return;
    const refresh = () => {
      void refreshEmergencies();
      void invalidateParentData();
      void queryClient.invalidateQueries({ queryKey: teacherKeys.chatThreads() });
    };
    const api = notifications;
    api.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    let handledId: string | null = null;
    const onTap = (response: ReturnType<typeof api.getLastNotificationResponse>) => {
      if (!response || response.notification.request.identifier === handledId) return;
      handledId = response.notification.request.identifier;
      api.clearLastNotificationResponse();
      refresh();
      latest.current(response.notification.request.content.data ?? null);
    };
    onTap(api.getLastNotificationResponse()); // The tap that opened the app.
    const tapped = api.addNotificationResponseReceivedListener(onTap);
    const onReceived = api.addNotificationReceivedListener(refresh);
    return () => {
      tapped.remove();
      onReceived.remove();
    };
  }, []);
}
