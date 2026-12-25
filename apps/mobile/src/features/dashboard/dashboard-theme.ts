import type { AppThemePalette } from '../../theme/theme-palettes';

export const CARD_GAP = 12;
export const CARD_RADIUS = 22;
export const CARD_PADDING = 16;

/** Report card: deep teal in both appearances, with the gold of a kasavu border. */
export const reportTones = {
  start: '#0C7A73',
  end: '#064744',
  ink: '#FFFFFF',
  inkSoft: '#CDE8E3',
  gold: '#E6C15C',
  track: 'rgba(255, 255, 255, 0.18)',
  footer: 'rgba(0, 32, 31, 0.28)',
  control: 'rgba(255, 255, 255, 0.14)',
} as const;

/** Tones for the quiet cards around the report card. */
export function dashboardTones({ appearance, colors, glass }: AppThemePalette) {
  if (appearance === 'dark') {
    return {
      ink: colors.text,
      inkSoft: colors.textMuted,
      accent: colors.primaryAccent,
      cardFill: glass.panelFill,
      cardShadow: `inset 0px 0px 0px 1px ${glass.edgeBorder}, 0px 6px 16px rgba(0, 0, 0, 0.3)`,
      controlFill: glass.panelFill,
      track: 'rgba(255, 255, 255, 0.1)',
      iconFill: 'rgba(255, 255, 255, 0.08)',
      rule: colors.border,
      brandStart: '#2BA79D',
      brandEnd: '#0B6E68',
    };
  }
  return {
    ink: '#17383B',
    inkSoft: '#4A666A',
    accent: '#0A7A73',
    cardFill: 'rgba(255, 255, 255, 0.86)',
    cardShadow: '0px 8px 24px rgba(28, 78, 78, 0.1), 0px 1px 2px rgba(28, 78, 78, 0.06)',
    controlFill: '#FFFFFF',
    track: '#DFEBE8',
    iconFill: '#E4F1EE',
    rule: 'rgba(40, 90, 90, 0.12)',
    brandStart: '#35ADA3',
    brandEnd: '#0B7F78',
  };
}
