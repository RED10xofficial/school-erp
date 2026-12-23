import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getMeMobile, logoutMobile, type ActiveMode, type MeUser } from '../api/auth';
import { ApiError } from '../api/http';
import { queryClient } from '../api/query-client';
import { clearSessionToken, getSessionToken } from '../lib/session';

type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: MeUser; requiresModeSelection: boolean; availableModes: ActiveMode[] };

type SessionContextValue = SessionState & {
  /** Re-reads `/v1/me` — call after login, mode switch or active-child change. */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

const BOOTSTRAP_TIMEOUT_MS = 10_000;

async function loadSession(): Promise<SessionState> {
  const token = await getSessionToken();
  if (!token) return { status: 'signedOut' };

  const result = await getMeMobile(token);
  if (result.ok && result.body.user) {
    return {
      status: 'signedIn',
      user: result.body.user,
      requiresModeSelection: result.body.requires_mode_selection ?? false,
      availableModes: result.body.available_modes ?? [],
    };
  }
  // Keep the token on network failure so an offline launch does not sign the parent out.
  if (result.status !== 0) await clearSessionToken();
  return { status: 'signedOut' };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    setState(await loadSession());
  }, []);

  const signOut = useCallback(async () => {
    try {
      const token = await getSessionToken();
      if (token) await logoutMobile(token);
    } finally {
      // Always wipe the token and cached child data from the device, even if the
      // server call failed (offline) — a shared phone must not keep a family's data.
      await clearSessionToken();
      queryClient.clear();
      setState({ status: 'signedOut' });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cap = setTimeout(() => {
      if (!cancelled) setState((prev) => (prev.status === 'loading' ? { status: 'signedOut' } : prev));
    }, BOOTSTRAP_TIMEOUT_MS);

    loadSession()
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'signedOut' });
      })
      .finally(() => clearTimeout(cap));

    return () => {
      cancelled = true;
      clearTimeout(cap);
    };
  }, []);

  // The account was closed or the login ended while the app was open: check with the server, then
  // wipe what is on screen, as signing out does.
  useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        if (event.type !== 'updated' || event.action.type !== 'error') return;
        const { error } = event.action;
        if (!(error instanceof ApiError) || error.status !== 401) return;
        void loadSession().then((next) => {
          if (next.status !== 'signedOut') return;
          queryClient.clear();
          setState(next);
        });
      }),
    [],
  );

  const value = useMemo(() => ({ ...state, refresh, signOut }), [state, refresh, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

/** Signed-in user; only call below the signed-in navigator. */
export function useCurrentUser(): MeUser {
  const session = useSession();
  if (session.status !== 'signedIn') throw new Error('useCurrentUser called without a signed-in session');
  return session.user;
}
