import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { alertTextKey, targetOf } from '../inbox/inbox-pages';

const src = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url).href), 'utf8');
const EN = en as Record<string, string>;
const ML = ml as Record<string, string>;
const SCREENS = [
  'ParentHomeworkScreen',
  'HandInHomeworkScreen',
  'StudyMaterialScreen',
  'MaterialCard',
  'TeacherHomeworkFormScreen',
  'TeacherHomeworkListScreen',
  'TeacherHomeworkCheckScreen',
  'TeacherMaterialsScreen',
  'TeacherMaterialFormScreen',
];

describe('F59 handing in homework and study material (phone)', () => {
  it('has every text in both languages', () => {
    const all = SCREENS.map((name) => src(`${name}.tsx`)).join('\n');
    const keys = [...all.matchAll(/'((?:(?:parent|teacher)\.(?:homework|materials)|materials)\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    keys.push(alertTextKey('homework_comment'), alertTextKey('material_added'));
    expect(keys.length).toBeGreaterThan(80);
    for (const key of keys) {
      expect(EN[key], key).toBeTruthy();
      expect(ML[key], key).toMatch(/[\u0D00-\u0D7F]{3}/);
    }
  });

  it('a tapped alert opens the homework or the study material', () => {
    const alert = (name: string) =>
      targetOf({ id: 'a', kind: 'homework', at: '', pinned: false, is_new: true, type: 'alert', alert: name });
    expect(alert('homework_comment')).toBe('Homework');
    expect(alert('material_added')).toBe('StudyMaterial');
    expect(src('../notifications/usePush.ts')).toContain("  'materials',");
    expect(src('../../navigation/ParentNavigator.tsx')).toContain("screen === 'materials') navigation.navigate('StudyMaterial')");
  });

  it('asks before work or study material is deleted, and says who sees the photos', () => {
    const parent = src('ParentHomeworkScreen.tsx');
    expect(parent.indexOf('Alert.alert(')).toBeLessThan(parent.indexOf('takeBackHomeworkMobile(token'));
    expect(src('TeacherMaterialsScreen.tsx')).toContain('onPress={() => askRemove(item)}');
    expect(src('HandInHomeworkScreen.tsx')).toContain("t('parent.homework.handIn.privacy')");
    for (const text of [EN, ML]) expect(text['parent.homework.handIn.privacy']).toContain('30');
  });
});
