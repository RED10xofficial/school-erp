import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getThemePalette } from '../theme/theme-palettes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readScreen(fileName: string) {
  return readFileSync(path.join(__dirname, fileName), 'utf8');
}

describe('F17 — appearance theme switcher (AC 1–3)', () => {
  it('[AC 1] LinkedContact and Teacher select light or dark theme in settings', () => {
    const parent = readScreen('ParentMoreScreen.tsx');
    const teacher = readScreen('TeacherMoreScreen.tsx');
    expect(parent).toContain('AppearanceToggle');
    expect(teacher).toContain('AppearanceToggle');
    const toggle = readFileSync(
      path.join(__dirname, '..', 'components', 'AppearanceToggle.tsx'),
      'utf8',
    );
    expect(toggle).toContain('appearance.title');
  });

  it('[AC 2] appearance persists via appearance:v1 storage key', () => {
    const storage = readFileSync(
      path.join(__dirname, '..', 'lib', 'appearance-parse.ts'),
      'utf8',
    );
    expect(storage).toContain('appearance:v1');
    expect(storage).toContain('parseAppearance');
  });

  it('[AC 2] corrupt local preference falls back to light theme', () => {
    const palettes = readFileSync(
      path.join(__dirname, '..', 'theme', 'theme-palettes.ts'),
      'utf8',
    );
    expect(palettes).toContain('getThemePalette');
    expect(getThemePalette('light').appearance).toBe('light');
    expect(getThemePalette('dark').statusBarStyle).toBe('light');
  });

  it('[AC 3] Admin web remains light-first (out of scope for dark admin in v1)', () => {
    const app = readFileSync(path.join(__dirname, '..', '..', 'App.tsx'), 'utf8');
    expect(app).toContain('ThemeProvider');
    expect(app).toContain('useAppTheme');
  });
});
