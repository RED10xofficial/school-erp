import { useSyncExternalStore } from 'react';
import * as SecureStore from 'expo-secure-store';

const STORAGE_KEY = 'ai_robot_closed';

/** `null` until read from the phone, so a closed robot never flashes up at launch. */
let closed: boolean | null = null;
let loading = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  closed = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (closed === null && !loading) {
    loading = true;
    SecureStore.getItemAsync(STORAGE_KEY)
      .catch(() => null)
      .then((value) => {
        // A choice made while this was loading wins.
        if (closed === null) set(value === '1');
      });
  }
  return () => {
    listeners.delete(listener);
  };
}

export function setRobotClosed(next: boolean) {
  set(next);
  SecureStore.setItemAsync(STORAGE_KEY, next ? '1' : '0').catch(() => {
    // Not saved: the choice still holds until the app is closed.
  });
}

/** Whether this phone's user closed the floating robot; `null` while unknown. */
export function useRobotClosed() {
  return useSyncExternalStore(subscribe, () => closed);
}
