import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { getThemePalette } from './theme-palettes';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const LIGHT_ARTWORK = 'only drawn on the light-only artwork, inside LightThemeScope';

/** Components that may keep the fixed light colours. Everything else must follow the theme. */
const FIXED_ON_PURPOSE: Record<string, string> = {
  'features/auth/ForgotPasswordScreen.tsx': LIGHT_ARTWORK,
  'features/auth/LoginScreen.tsx': LIGHT_ARTWORK,
  'features/auth/ResetPasswordScreen.tsx': LIGHT_ARTWORK,
  'features/children/ChildPickerCard.tsx': LIGHT_ARTWORK,
  'features/children/ChildPickerIcons.tsx': LIGHT_ARTWORK,
  'features/children/ChildSelectCarousel.tsx': LIGHT_ARTWORK,
  'ui/brand/LiquidGlassSplashBase.tsx': LIGHT_ARTWORK,
  'ui/brand/ClassSyncMark.tsx': `${LIGHT_ARTWORK}; BookHeartMark is white on brand teal everywhere`,
  'ui/icons/AuthIcons.tsx': 'default colour is for sign-in; themed screens pass their own',
  'features/emergency/EmergencyBanner.tsx': 'white text on a solid red or green alert in both looks',
};

/** `colors`, `glass`, `glassLight` and `glassDark` do not follow the theme; sizes and spacing are fine. */
export function importsFixedColours(source: string): boolean {
  return [...source.matchAll(/import\s+([^;]*?)\s+from\s+['"][^'"]*\/tokens['"]/g)].some(([, names]) =>
    /\*\s+as\b|\b(colors|glass|glassLight|glassDark)\b/.test(names!),
  );
}

const usingFixed = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((file) => file.split(path.sep).join('/'))
  .filter((file) => file.endsWith('.tsx'))
  .filter((file) => importsFixedColours(readFileSync(path.join(SRC, file), 'utf8')));

/** WCAG contrast of two hex colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, blue] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * blue!;
  };
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}

describe('dark look stays readable', () => {
  it('screens take colours from useAppTheme or createThemedStyles, not from tokens', () => {
    expect(usingFixed.filter((file) => !(file in FIXED_ON_PURPOSE))).toEqual([]);
  });

  it('the list of exceptions has no stale entries', () => {
    expect(Object.keys(FIXED_ON_PURPOSE).filter((file) => !usingFixed.includes(file))).toEqual([]);
  });

  it('spots every way of importing the fixed colours', () => {
    expect(importsFixedColours("import { colors, spacing } from '../../theme/tokens';")).toBe(true);
    expect(importsFixedColours("import {\n  glassLight,\n  radius,\n} from '../theme/tokens';")).toBe(true);
    expect(importsFixedColours("import * as tokens from '../theme/tokens';")).toBe(true);
    expect(importsFixedColours("import { spacing, type as typeScale } from '../theme/tokens';")).toBe(false);
  });

  it('text colours reach AA on the dark surfaces', () => {
    const { colors } = getThemePalette('dark');
    for (const key of ['text', 'textMuted', 'textTertiary', 'brandText', 'primaryAccent', 'error', 'warning', 'success'] as const) {
      for (const surface of [colors.surfaceWarm, colors.surfaceElevated]) {
        expect(contrast(colors[key], surface), key).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('text placed straight on the night temple wash reaches AA', () => {
    const { colors } = getThemePalette('dark');
    const wash = '#315f5e'; // brightest value of each channel in temple-wash-dark.jpg
    for (const key of ['text', 'textMuted', 'textTertiary', 'brandText', 'primaryAccent', 'error', 'warning', 'success'] as const) {
      expect(contrast(colors[key], wash), key).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('white reaches AA on the dark fills', () => {
    const { colors } = getThemePalette('dark');
    for (const fill of [colors.primaryBrand, colors.accentFill, colors.accent]) {
      expect(contrast(colors.primaryForeground, fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
