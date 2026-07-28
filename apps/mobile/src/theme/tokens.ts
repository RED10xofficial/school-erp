/** Semantic tokens from gothamFiles/docs/DESIGN-TOKENS.md (+ mobile hill theme). */
export const colors = {
  primary: '#0D6B5C',
  primaryForeground: '#FFFFFF',
  primaryMuted: '#E6F4F1',
  /** Brighter teal for selected icons on dark glass */
  primaryOnDark: '#5EEAD4',
  secondary: '#2F4A6B',
  secondaryForeground: '#FFFFFF',
  surface: '#F4F7F6',
  surfaceElevated: '#FFFFFF',
  surfaceSunken: '#F0EFEB',
  border: '#D8DAD6',
  text: '#1A1F1C',
  textMuted: '#5C6760',
  /** Netflix-style child switcher / dark shell */
  profileSheet: '#1e2736',
  profileSheetGlass: 'rgba(30, 39, 54, 0.94)',
  profileSheetText: '#F1F5F9',
  /** ≥4.5:1 on profileSheetGlass for captions */
  profileSheetMuted: '#B0BCC9',
  profileHeroScrim: 'rgba(8, 12, 20, 0.62)',
  profileSheetInputBg: 'rgba(255, 255, 255, 0.1)',
  profileSheetInputBorder: 'rgba(255, 255, 255, 0.18)',
  /** Placeholders on auth field inset — ≥4.5:1 on profileSheetInputBg */
  fieldPlaceholder: '#A8B4C2',
  fieldBorder: 'rgba(255, 255, 255, 0.32)',
  overlayScrim: 'rgba(8, 12, 20, 0.55)',
  error: '#B42318',
  errorMuted: '#FEF3F2',
  errorOnDark: '#FECACA',
  errorOnDarkBg: 'rgba(180, 35, 24, 0.28)',
  success: '#067647',
  successMuted: '#ECFDF3',
  successOnDark: '#6EE7B7',
  successOnDarkBg: 'rgba(6, 118, 71, 0.3)',
  warning: '#B54708',
  warningMuted: '#FFF6ED',
  warningOnDark: '#FDBA74',
  warningOnDarkBg: 'rgba(181, 71, 8, 0.3)',
} as const;

/** Stable avatar fills for child switcher tiles (Netflix-style grid). */
export const avatarPalette = [
  colors.primary,
  colors.secondary,
  colors.success,
  colors.warning,
] as const;

export const radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  authPanel: 32,
  full: 9999,
} as const;

export const spacing = {
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  touch: 44,
} as const;

export const touch = {
  min: spacing.touch,
  comfort: 48,
} as const;

export const type = {
  caption: 12,
  input: 16,
  button: 16,
  link: 14,
  title: 20,
  display: 24,
  brand: 32,
  avatarInitial: 36,
  avatarInitialSm: 14,
} as const;

/** Shared hill geometry — auth / welcome / child switcher. */
export const hill = {
  overlap: 64,
  cap: 52,
  stroke: 'rgba(255, 255, 255, 0.14)',
} as const;

/**
 * Mobile-only glass chrome — matches auth / child-switcher dark hill theme.
 * Admin web stays flat (DESIGN.md).
 */
export const glass = {
  blurIntensity: 48,
  blurTint: 'dark' as const,
  chromeFill: 'rgba(30, 39, 54, 0.78)',
  chromeFillAndroid: 'rgba(30, 39, 54, 0.92)',
  sheetFill: 'rgba(30, 39, 54, 0.9)',
  panelFill: 'rgba(30, 39, 54, 0.82)',
  dockFill: 'rgba(30, 39, 54, 0.96)',
  chromeBorder: 'rgba(255, 255, 255, 0.14)',
  chromeShine: 'rgba(255, 255, 255, 0.18)',
  ambientBase: '#1e2736',
  ambientPrimary: 'rgba(13, 107, 92, 0.22)',
  ambientSecondary: 'rgba(47, 74, 107, 0.28)',
  ambientMuted: 'rgba(232, 238, 244, 0.05)',
  ambientBlobLarge: 380,
  ambientBlobMedium: 280,
  ambientBlobSmall: 220,
  chromeHeaderInset: 56,
  chromeTabInset: 88,
  chromeLogoutInset: 36,
  chartTrack: 'rgba(255, 255, 255, 0.1)',
  /** Inset fields — lighter than sheet so borders and placeholders read */
  fieldFill: 'rgba(255, 255, 255, 0.12)',
  fieldFillFocused: 'rgba(255, 255, 255, 0.16)',
  chipFill: 'rgba(30, 39, 54, 0.68)',
  liquidSpecular: 'rgba(255, 255, 255, 0.07)',
  /** WCAG focus — primaryOnDark ring on dark glass */
  focusRingWidth: 2,
  pressScale: 0.97,
  pressOpacity: 0.92,
} as const;
