import { useMemo } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { useAppTheme } from './ThemeProvider';
import type { AppThemePalette } from './theme-palettes';

type NamedStyles<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Theme-aware `StyleSheet.create`. Styles are rebuilt only when the palette changes,
 * so components follow light/dark without reading static tokens.
 */
export function createThemedStyles<T extends NamedStyles<T>>(factory: (theme: AppThemePalette) => T) {
  return function useThemedStyles(): T {
    const { appearance, colors, glass, statusBarStyle } = useAppTheme();
    return useMemo(
      () => StyleSheet.create(factory({ appearance, colors, glass, statusBarStyle })),
      [appearance, colors, glass, statusBarStyle],
    );
  };
}
