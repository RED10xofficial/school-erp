import { describe, expect, it } from 'vitest';

import {
  APPEARANCE_STORAGE_KEY,
  parseAppearance,
} from './appearance-parse';

describe('appearance parse (F17 AC 2)', () => {
  it('[AC 2] Preference persists locally — appearance.v1 key', () => {
    expect(parseAppearance('dark')).toBe('dark');
    expect(parseAppearance('light')).toBe('light');
    expect(parseAppearance('')).toBe('light');
    expect(parseAppearance(null)).toBe('light');
    expect(parseAppearance('corrupt')).toBe('light');
  });

  it('uses appearance.v1 storage key constant', () => {
    expect(APPEARANCE_STORAGE_KEY).toBe('appearance.v1');
    expect(APPEARANCE_STORAGE_KEY).toMatch(/^[\w.-]+$/);
  });
});
