import type { ThemeColors } from './theme-palettes';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** Foreground + fill for a semantic state (status pills, notices, consent/freeze banners). */
export function toneColors(colors: ThemeColors, tone: Tone) {
  switch (tone) {
    case 'success':
      return { fg: colors.successText, bg: colors.successMuted };
    case 'warning':
      return { fg: colors.warningText, bg: colors.warningMuted };
    case 'danger':
      return { fg: colors.errorText, bg: colors.errorMuted };
    case 'info':
      return { fg: colors.primaryAccent, bg: colors.primaryMuted };
    default:
      return { fg: colors.textMuted, bg: colors.surfaceSunken };
  }
}
