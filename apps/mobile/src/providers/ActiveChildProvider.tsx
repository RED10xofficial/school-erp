import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { listChildrenMobile, setActiveChildMobile, type LinkedChildSummary, type LinkedChildrenPage } from '../api/parent';
import { invalidateParentData } from '../api/query-client';
import { getSessionToken } from '../lib/session';
import { useCurrentUser, useSession } from './SessionProvider';

type ActiveChildState =
  | { status: 'loading' }
  | { status: 'select' }
  | { status: 'ready'; child: LinkedChildSummary };

type ActiveChildContextValue = ActiveChildState & {
  multiChild: boolean;
  searchEnabled: boolean;
  /** Child already confirmed server-side (picker screens call `setActiveChildMobile`). */
  applyChild: (child: LinkedChildSummary) => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
};

const ActiveChildContext = createContext<ActiveChildContextValue | null>(null);

/** Resolves which linked child the parent is viewing (F5) and exposes switching. */
export function ActiveChildProvider({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const { refresh } = useSession();
  const [state, setState] = useState<ActiveChildState>({ status: 'loading' });
  const [multiChild, setMultiChild] = useState(false);
  const [searchEnabled, setSearchEnabled] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const applyChild = useCallback(
    (child: LinkedChildSummary) => {
      invalidateParentData();
      setState({ status: 'ready', child });
      setPickerOpen(false);
      void refresh();
    },
    [refresh],
  );

  useEffect(() => {
    let cancelled = false;

    async function resolve() {
      const token = await getSessionToken();
      if (!token) return;
      const list = await listChildrenMobile(token);
      if (cancelled) return;
      if (!list.ok) {
        setState({ status: 'select' });
        return;
      }

      const page = list.body as LinkedChildrenPage;
      setMultiChild(page.total_active > 1);
      setSearchEnabled(page.search_enabled);

      const current = page.items.find((item) => item.student_id === user.active_student_id);
      if (current) {
        setState({ status: 'ready', child: current });
        return;
      }

      const only = page.total_active === 1 ? page.items[0] : undefined;
      if (only) {
        const picked = await setActiveChildMobile(token, only.student_id);
        if (!cancelled && picked.ok) {
          applyChild(only);
          return;
        }
      }
      if (!cancelled) setState({ status: 'select' });
    }

    void resolve();
    return () => {
      cancelled = true;
    };
    // Resolve once per signed-in user; switching children goes through applyChild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  const value = useMemo(
    () => ({ ...state, multiChild, searchEnabled, applyChild, pickerOpen, setPickerOpen }),
    [state, multiChild, searchEnabled, applyChild, pickerOpen],
  );
  return <ActiveChildContext.Provider value={value}>{children}</ActiveChildContext.Provider>;
}

export function useActiveChild(): ActiveChildContextValue {
  const ctx = useContext(ActiveChildContext);
  if (!ctx) throw new Error('useActiveChild must be used inside ActiveChildProvider');
  return ctx;
}

/** Child for screens rendered only after a child is selected. */
export function useSelectedChild(): LinkedChildSummary {
  const ctx = useActiveChild();
  if (ctx.status !== 'ready') throw new Error('useSelectedChild called before a child was selected');
  return ctx.child;
}
