import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  loadAppearance,
  saveAppearance,
  type Appearance,
} from '../lib/appearance-storage';
import { getThemePalette, type AppThemePalette } from './theme-palettes';

type ThemeContextValue = AppThemePalette & {
  setAppearance: (appearance: Appearance) => Promise<void>;
  ready: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearanceState] = useState<Appearance>('light');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadAppearance()
      .then((stored) => {
        if (!cancelled) {
          setAppearanceState(stored);
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setAppearance = useCallback(async (next: Appearance) => {
    await saveAppearance(next);
    setAppearanceState(next);
  }, []);

  const palette = useMemo(() => getThemePalette(appearance), [appearance]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...palette,
      setAppearance,
      ready,
    }),
    [palette, ready, setAppearance],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Pins the light look for screens drawn on light-only artwork (sign-in, child gate). */
export function LightThemeScope({ children }: { children: ReactNode }) {
  const outer = useAppTheme();
  const value = useMemo<ThemeContextValue>(() => ({ ...outer, ...getThemePalette('light') }), [outer]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme requires ThemeProvider');
  }
  return ctx;
}
