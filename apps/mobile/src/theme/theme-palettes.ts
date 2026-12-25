import type { Appearance } from '../lib/appearance-parse';
import { colors as baseColors, glassDark, glassLight } from './tokens';

/** Widened from `as const` tokens so dark remaps type-check. */
export type ThemeColors = { readonly [K in keyof typeof baseColors]: string };

const lightGlass = {
  ...glassLight,
  chipFill: 'rgba(255, 255, 255, 0.45)',
  chromeHeaderInset: 56,
  chromeTabInset: 88,
  chromeLogoutInset: 36,
  chartTrack: 'rgba(15, 58, 51, 0.10)',
  edgeBorder: glassLight.edgeBorder,
  shadow: glassLight.shadow,
} as const;

export type ThemeGlass = {
  readonly [K in keyof typeof lightGlass]: (typeof lightGlass)[K] extends number
    ? number
    : (typeof lightGlass)[K] extends 'light' | 'dark'
      ? 'light' | 'dark'
      : string;
};

const darkColors: ThemeColors = {
  ...baseColors,
  surface: '#141c1f',
  surfaceWarm: '#12181b',
  surfaceWarmAlt: '#1a2226',
  surfaceElevated: '#243035',
  surfaceSunken: '#0f1416',
  border: 'rgba(255, 255, 255, 0.28)',
  text: baseColors.profileSheetText,
  /** Text shades stay AA over the brightest part of the night wash, not only on cards. */
  textMuted: '#D5DEE7',
  textTertiary: '#CAD4DE',
  primaryAccent: baseColors.primaryOnDark,
  brandText: baseColors.primaryOnDark,
  accentFill: baseColors.primaryBrand,
  error: '#FECACA',
  success: '#6EE7B7',
  warning: '#FCD34D',
  primaryMuted: 'rgba(94, 234, 212, 0.16)',
  fieldBorder: 'rgba(255, 255, 255, 0.36)',
  fieldPlaceholder: '#AAB7C5',
  overlayScrim: 'rgba(0, 0, 0, 0.65)',
  successMuted: baseColors.successOnDarkBg,
  warningMuted: baseColors.warningOnDarkBg,
  errorMuted: baseColors.errorOnDarkBg,
  successText: baseColors.successOnDark,
  warningText: baseColors.warningOnDark,
  errorText: baseColors.errorOnDark,
};

const darkGlass: ThemeGlass = {
  ...glassDark,
  tint: 'rgba(30, 39, 54, 0.24)',
  /** See-through enough for the night wash to show behind card-heavy screens. */
  panelFill: 'rgba(18, 32, 40, 0.58)',
  edgeBorder: 'rgba(255, 255, 255, 0.26)',
  chromeBorder: 'rgba(255, 255, 255, 0.26)',
  chromeShine: 'rgba(255, 255, 255, 0.3)',
  shadow: 'rgba(0, 0, 0, 0.35)',
  liquidSpecular: glassDark.liquidSpecular,
  rimGlow: 'rgba(255, 255, 255, 0.12)',
};

export type AppThemePalette = {
  appearance: Appearance;
  colors: ThemeColors;
  glass: ThemeGlass;
  statusBarStyle: 'light' | 'dark';
};

export function getThemePalette(appearance: Appearance): AppThemePalette {
  if (appearance === 'dark') {
    return {
      appearance,
      colors: darkColors,
      glass: darkGlass,
      statusBarStyle: 'light',
    };
  }
  return {
    appearance,
    colors: baseColors,
    glass: lightGlass,
    statusBarStyle: 'dark',
  };
}
