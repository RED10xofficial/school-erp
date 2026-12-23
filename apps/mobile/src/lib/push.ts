import { isRunningInExpoGo } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

type Notifications = typeof import('expo-notifications');

/** Null where alerts cannot work: Expo Go on Android has no push support and warns on import. */
export const notifications: Notifications | null =
  Platform.OS === 'android' && isRunningInExpoGo()
    ? null
    : // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('expo-notifications') as Notifications);

export type PushPermission = 'granted' | 'ask' | 'blocked' | 'unsupported';

export async function getPushPermission(): Promise<PushPermission> {
  if (!notifications) return 'unsupported';
  const { granted, canAskAgain } = await notifications.getPermissionsAsync();
  if (granted) return 'granted';
  return canAskAgain ? 'ask' : 'blocked';
}

/** Shows the system question. */
export async function askPushPermission(channelName: string): Promise<PushPermission> {
  if (!notifications) return 'unsupported';
  if (Platform.OS === 'android') {
    // Android shows its question only once a channel exists.
    await notifications.setNotificationChannelAsync('default', {
      name: channelName,
      importance: notifications.AndroidImportance.HIGH,
    });
  }
  await notifications.requestPermissionsAsync();
  return getPushPermission();
}

const STAND_IN_KEY = 'classsync_push_stand_in';
const TOKEN_TIMEOUT_MS = 8_000;

/** Development builds without an Expo project get an id that only the stand-in sender accepts. */
async function standInToken(): Promise<string> {
  let id = await SecureStore.getItemAsync(STAND_IN_KEY);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    await SecureStore.setItemAsync(STAND_IN_KEY, id);
  }
  return `StandInToken[${id}]`;
}

export async function getPushToken(): Promise<string | null> {
  if (!notifications) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), TOKEN_TIMEOUT_MS);
    });
    return (await Promise.race([notifications.getExpoPushTokenAsync(), timeout])).data;
  } catch {
    return __DEV__ ? standInToken() : null;
  } finally {
    clearTimeout(timer);
  }
}

const ASKED_KEY = 'classsync_push_asked';

/** The app explains and asks once by itself; after that only from Settings. */
export const wasPushAsked = async () => (await SecureStore.getItemAsync(ASKED_KEY)) != null;
export const markPushAsked = () => SecureStore.setItemAsync(ASKED_KEY, '1');
