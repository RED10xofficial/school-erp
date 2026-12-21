import { QueryClient, focusManager } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { ApiError } from './http';
import { parentKeys } from './query-keys';

const MAX_RETRIES = 2;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      retry: (failureCount, error) => {
        // Client errors (403 frozen consent, 404) will not fix themselves on retry.
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < MAX_RETRIES;
      },
    },
  },
});

/** Marks parent data stale after a write — one child's scope, or every child when omitted. */
export function invalidateParentData(studentId?: string) {
  return queryClient.invalidateQueries({ queryKey: studentId ? parentKeys.child(studentId) : parentKeys.all });
}

/** Refetch stale queries when the app returns to the foreground. */
export function bindQueryFocus() {
  const subscription = AppState.addEventListener('change', (status) => {
    if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
  });
  return () => subscription.remove();
}
