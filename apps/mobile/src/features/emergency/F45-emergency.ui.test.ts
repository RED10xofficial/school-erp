import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

/** Read, not imported: the screens pull in React Native. */
const read = (file: string) => readFileSync(fileURLToPath(new URL(file, import.meta.url).href), 'utf8');
const texts = { en: en as Record<string, string>, ml: ml as Record<string, string> };

describe('F45 — Emergency message (mobile)', () => {
  it('lies over the parent and the teacher pages, and looks again every minute', () => {
    const root = read('../../navigation/RootNavigator.tsx');
    expect(root.indexOf('<EmergencyBanner />')).toBeGreaterThan(root.indexOf('<TeacherNavigator />'));
    expect(read('useEmergencies.ts')).toContain('refetchInterval: LOOK_AGAIN_MS');
  });

  it('stays readable on both first pages after it is confirmed', () => {
    expect(read('../dashboard/ParentHomeScreen.tsx')).toContain('<EmergencyNotice />');
    expect(read('../dashboard/TeacherDashboardScreen.tsx')).toContain('<EmergencyNotice />');
  });

  it('every string exists in English and Malayalam, with the same values filled in', () => {
    const keys = Object.keys(texts.en).filter((k) => /^(admin\.)?(emergency|quiet)\.|^chat\.away\.|^teacher\.notifications\./.test(k));
    expect(keys.length).toBeGreaterThan(70);
    const values = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();
    for (const key of keys) {
      expect(texts.ml[key], `ml ${key}`).toBeTruthy();
      expect(values(texts.ml[key]!), key).toEqual(values(texts.en[key]!));
    }
    const sources = ['EmergencyBanner.tsx', 'useEmergencies.ts', '../notifications/TeacherNotificationsScreen.tsx'].map(read);
    for (const [, key] of sources.join('').matchAll(/t\('([\w.]+)'/g)) expect(texts.en[key!], key).toBeTruthy();
  });
});
