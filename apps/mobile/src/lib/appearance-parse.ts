export type Appearance = 'light' | 'dark';

export const APPEARANCE_STORAGE_KEY = 'appearance:v1';

export function parseAppearance(raw: string | null | undefined): Appearance {
  if (raw === 'dark') return 'dark';
  return 'light';
}
