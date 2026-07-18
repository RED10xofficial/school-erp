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
