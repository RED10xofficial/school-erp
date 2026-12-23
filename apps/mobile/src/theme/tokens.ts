/** Semantic tokens from gothamFiles/docs/DESIGN-TOKENS.md (mobile glass rev 3). */
export const colors = {
  primary: '#0D6B5C',
  primaryForeground: '#FFFFFF',
  primaryMuted: '#E6FBF5',
  /** Mobile brand teal (text, logo, icons). */
  primaryAccent: '#00756E',
  primaryBrand: '#006D6D',
  primaryCtaStart: '#006D6D',
  primaryCtaMid: '#006D6D',
  primaryCtaEnd: '#005A5A',
  accent: '#0B6E63',
  accentDeep: '#074B42',
  /** Brighter teal for selected icons on dark glass (F17). */
  primaryOnDark: '#5EEAD4',
  secondary: '#2F4A6B',
  secondaryForeground: '#FFFFFF',
  surface: '#F4F7F6',
  /** Warm cream ambient base for liquid-glass. */
  surfaceWarm: '#F7F4EF',
  surfaceWarmAlt: '#F2EEE3',
  surfaceElevated: '#FFFFFF',
  surfaceSunken: '#F0EFEB',
  border: '#D8DAD6',
  /** Text tones keep AA contrast on the temple wash, not just on white glass. */
  text: '#1F4C47',
  textMuted: '#325A55',
  textTertiary: '#5A7A75',
  /** Netflix-style child switcher / dark shell (F17 only). */
  profileSheet: '#1e2736',
  profileSheetGlass: 'rgba(30, 39, 54, 0.94)',
  profileSheetText: '#F1F5F9',
  profileSheetMuted: '#B0BCC9',
  profileHeroScrim: 'rgba(8, 12, 20, 0.62)',
  profileSheetInputBg: 'rgba(255, 255, 255, 0.1)',
  profileSheetInputBorder: 'rgba(255, 255, 255, 0.18)',
  fieldPlaceholder: '#7A9691',
  fieldBorder: 'rgba(180, 200, 196, 0.45)',
  overlayScrim: 'rgba(8, 12, 20, 0.55)',
  error: '#EF4444',
  errorMuted: '#FEF3F2',
  errorOnDark: '#FECACA',
  errorOnDarkBg: 'rgba(180, 35, 24, 0.28)',
  success: '#1FA976',
  successMuted: '#ECFDF3',
  successOnDark: '#6EE7B7',
  successOnDarkBg: 'rgba(6, 118, 71, 0.3)',
  warning: '#F59E0B',
  warningMuted: '#FFF6ED',
  /** Status text on the matching `*Muted` fill — AA (≥4.5:1) in both appearances. */
  successText: '#067647',
  warningText: '#B54708',
  errorText: '#B42318',
  warningOnDark: '#FDBA74',
  warningOnDarkBg: 'rgba(181, 71, 8, 0.3)',
} as const;

/**
 * Mobile-only glass chrome — light liquid-glass (rev 3).
 */
export const glassLight = {
  blurTint: 'light' as const,
  blurIntensity: 28,
  chromeFill: 'rgba(255, 255, 255, 0.55)',
  chromeFillAndroid: 'rgba(255, 255, 255, 0.82)',
  sheetFill: 'rgba(255, 255, 255, 0.62)',
  panelFill: 'rgba(255, 255, 255, 0.42)',
  dockFill: 'rgba(255, 255, 255, 0.72)',
  chromeBorder: 'rgba(0, 117, 110, 0.12)',
  edgeBorder: 'rgba(255, 255, 255, 0.92)',
  chromeShine: 'rgba(255, 255, 255, 0.82)',
  liquidSpecular: 'rgba(255, 255, 255, 0.28)',
  rimGlow: 'rgba(255, 255, 255, 0.78)',
  tint: 'rgba(252, 250, 246, 0.12)',
  ambientBase: colors.surfaceWarm,
  ambientPrimary: 'rgba(16, 188, 160, 0.14)',
  ambientSecondary: 'rgba(10, 127, 107, 0.12)',
  ambientMuted: 'rgba(242, 238, 227, 0.4)',
  ambientBlobLarge: 380,
  ambientBlobMedium: 280,
  ambientBlobSmall: 220,
  focusRingWidth: 2,
  pressScale: 0.97,
  pressOpacity: 0.92,
  fieldFill: 'rgba(255, 255, 255, 0.78)',
  fieldFillFocused: 'rgba(255, 255, 255, 0.9)',
  shadow: 'rgba(0, 0, 0, 0.18)',
} as const;

/** Default chrome = light glass (rev 3). */
export const glass = {
  ...glassLight,
  chipFill: 'rgba(255, 255, 255, 0.45)',
  chromeHeaderInset: 56,
  chromeTabInset: 88,
  chromeLogoutInset: 36,
  chartTrack: 'rgba(15, 58, 51, 0.10)',
} as const;

/** F17 dark remap — not the default shell. */
export const glassDark = {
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
  fieldFill: 'rgba(255, 255, 255, 0.12)',
  fieldFillFocused: 'rgba(255, 255, 255, 0.16)',
  chipFill: 'rgba(30, 39, 54, 0.68)',
  liquidSpecular: 'rgba(255, 255, 255, 0.07)',
  focusRingWidth: 2,
  pressScale: 0.97,
  pressOpacity: 0.92,
} as const;

export const avatarPalette = [
  colors.primaryAccent,
  colors.accent,
  colors.success,
  colors.warning,
] as const;

export const radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  glass: 18,
  authPanel: 48,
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
  body: 15,
  headline: 17,
  title: 20,
  display: 24,
  largeTitle: 30,
  brand: 28,
  /** Splash / welcome wordmark — mock 48px @ 576pt width. */
  wordmark: 48,
  /** Hero badge — mock 124px @ 576pt width. */
  badgeHero: 124,
  avatarInitial: 36,
  avatarInitialSm: 14,
} as const;

export const hill = {
  overlap: 64,
  cap: 52,
  stroke: 'rgba(255, 255, 255, 0.14)',
} as const;
