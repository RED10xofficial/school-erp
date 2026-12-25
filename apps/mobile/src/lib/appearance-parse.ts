export type Appearance = 'light' | 'dark';

// SecureStore only takes letters, digits, '.', '-' and '_' in a key; anything else throws.
export const APPEARANCE_STORAGE_KEY = 'appearance.v1';

export function parseAppearance(raw: string | null | undefined): Appearance {
  if (raw === 'dark') return 'dark';
  return 'light';
}
