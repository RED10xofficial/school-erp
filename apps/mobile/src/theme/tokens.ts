/** Semantic tokens from gothamFiles/docs/DESIGN-TOKENS.md */
export const colors = {
  primary: '#0D6B5C',
  primaryForeground: '#FFFFFF',
  primaryMuted: '#E6F4F1',
  surface: '#F4F7F6',
  surfaceElevated: '#FFFFFF',
  surfaceSunken: '#F0EFEB',
  border: '#D8DAD6',
  text: '#1A1F1C',
  textMuted: '#5C6760',
  overlayScrim: 'rgba(26, 31, 28, 0.4)',
  error: '#B42318',
  errorMuted: '#FEF3F2',
  warning: '#B54708',
  warningMuted: '#FFF6ED',
} as const;

export const radius = {
  md: 8,
  lg: 12,
  xl: 16,
  authPanel: 32,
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
  input: 16,
  button: 16,
  link: 14,
} as const;

/** Mobile-only glass chrome — admin web stays flat (DESIGN.md). */
export const glass = {
  blurIntensity: 85,
  chromeFill: 'rgba(255, 255, 255, 0.32)',
  chromeFillAndroid: 'rgba(244, 247, 246, 0.92)',
  sheetFill: 'rgba(255, 255, 255, 0.78)',
  chromeBorder: 'rgba(216, 218, 214, 0.55)',
  chromeShine: 'rgba(255, 255, 255, 0.65)',
  ambientBase: 'rgba(230, 244, 241, 0.35)',
  ambientPrimary: 'rgba(13, 107, 92, 0.22)',
  ambientSecondary: 'rgba(47, 74, 107, 0.12)',
  ambientMuted: 'rgba(13, 107, 92, 0.14)',
  ambientBlobLarge: 320,
  ambientBlobMedium: 240,
  ambientBlobSmall: 180,
  chromeHeaderInset: 52,
  chromeLogoutInset: 36,
} as const;
