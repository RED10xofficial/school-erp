import { useQuery } from '@tanstack/react-query';
import { createContext, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import { listChildrenMobile, setActiveChildMobile, type LinkedChildrenPage } from '../../api/parent';
import { getPushSettingsMobile, registerPushDeviceMobile, type AlertKind, type PushSettings } from '../../api/push';
import { invalidateParentData, queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import {
  askPushPermission,
  getPushPermission,
  getPushToken,
  markPushAsked,
  notifications,
  wasPushAsked,
} from '../../lib/push';
import { useActiveChild } from '../../providers/ActiveChildProvider';

const PERMISSION_KEY = ['push-permission'];

export function usePushSettings() {
  return useQuery({
    queryKey: parentKeys.notifications(),
    queryFn: () => callAuthed<PushSettings>(getPushSettingsMobile),
  });
}

/** Read again when the app returns, as it can be changed in the phone's settings. */
export function usePushPermission() {
  return useQuery({ queryKey: PERMISSION_KEY, queryFn: getPushPermission, staleTime: 0 }).data ?? null;
}

export async function turnOnPush(channelName: string): Promise<void> {
  queryClient.setQueryData(PERMISSION_KEY, await askPushPermission(channelName));
}

/** Keeps this phone registered while the parent is signed in, and explains and asks once. */
export function usePushRegistration() {
  const { t, i18n } = useTranslation();
  const available = usePushSettings().data?.available ?? false;
  const permission = usePushPermission();
  const language = i18n.language === 'ml' ? 'ml' : 'en';

  useEffect(() => {
    if (!available || permission !== 'granted') return;
    void getPushToken().then((token) =>
      // A failure is not shown: the app registers again the next time it opens.
      token ? callAuthed((auth) => registerPushDeviceMobile(auth, { token, language })).catch(() => {}) : null,
    );
  }, [available, permission, language]);

  useEffect(() => {
    if (!available || permission !== 'ask') return;
    void wasPushAsked().then((asked) => {
      if (asked) return;
      void markPushAsked();
      Alert.alert(t('parent.notifications.ask.title'), t('parent.notifications.ask.body'), [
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

type AlertScreen = AlertKind | 'certificates';
const SCREENS: AlertScreen[] = ['attendance', 'bus', 'requests', 'health', 'events', 'certificates'];
/** These pages show every child of the parent, also one who cannot be selected. */
const WITHOUT_CHILD: AlertScreen[] = ['requests', 'certificates'];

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

  useEffect(() => {
    if (!notifications) return;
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
      setData(response.notification.request.content.data ?? null);
    };
    onTap(api.getLastNotificationResponse()); // The tap that opened the app.
    const onTapped = api.addNotificationResponseReceivedListener(onTap);
    const onReceived = api.addNotificationReceivedListener(() => void invalidateParentData());
    return () => {
      onTapped.remove();
      onReceived.remove();
    };
  }, []);

  return useMemo(() => ({ screen, clear: () => setScreen(null) }), [screen]);
}
