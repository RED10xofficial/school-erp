import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F33 — Homework (mobile)', () => {
  const screens = [
    'ParentHomeworkScreen',
    'TeacherHomeworkClassesScreen',
    'TeacherHomeworkListScreen',
    'TeacherHomeworkFormScreen',
  ]
    .map((name) => read(`${name}.tsx`))
    .join('\n');

  it('the home shortcut opens homework', () => {
    const tabs = read('../../navigation/ParentTabsNavigator.tsx');
    expect(tabs).toContain("onOpenHomework={() => navigation.navigate('Homework')}");
  });

  it('asks before removing homework', () => {
    const form = read('TeacherHomeworkFormScreen.tsx');
    const alert = form.indexOf('Alert.alert(');
    expect(alert).toBeGreaterThan(0);
    expect(alert).toBeLessThan(form.indexOf('deleteHomeworkMobile(token'));
    expect(form).toContain('confirmRemove(homework.id)');
  });

  it('every string exists in English and Malayalam', () => {
    const keys = [...screens.matchAll(/'((?:parent|teacher)\.homework\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    keys.push('parent.homework.status.seen', 'parent.homework.status.done');
    keys.push('parent.tab.homework', 'teacher.tab.homework');
    for (const code of ['BAD_DUE_DATE', 'NOT_ASSIGNED', 'NOT_FOUND', 'save']) {
      keys.push(`teacher.homework.error.${code}`);
    }
    expect(keys.length).toBeGreaterThan(30);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
