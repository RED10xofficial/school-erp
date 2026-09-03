import * as SecureStore from 'expo-secure-store';

import {
  APPEARANCE_STORAGE_KEY,
  parseAppearance,
  type Appearance,
} from './appearance-parse';

export type { Appearance } from './appearance-parse';
export { APPEARANCE_STORAGE_KEY, parseAppearance } from './appearance-parse';

export async function loadAppearance(
  getItem: (key: string) => Promise<string | null> = SecureStore.getItemAsync,
): Promise<Appearance> {
  try {
    return parseAppearance(await getItem(APPEARANCE_STORAGE_KEY));
  } catch {
    return 'light';
  }
}

export async function saveAppearance(
  appearance: Appearance,
  setItem: (key: string, value: string) => Promise<void> = SecureStore.setItemAsync,
): Promise<void> {
  await setItem(APPEARANCE_STORAGE_KEY, appearance);
}
