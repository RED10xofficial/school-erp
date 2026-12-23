import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

import { firstDayToShow, isoWeekday } from './weekdays';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F34 — Timetable (mobile)', () => {
  it('opens on today, or on the next school day', () => {
    const schoolDays = [1, 2, 3, 4, 5];
    expect(firstDayToShow(schoolDays, 3)).toBe(3);
    expect(firstDayToShow(schoolDays, 6)).toBe(1);
    expect(firstDayToShow([1, 3], 2)).toBe(3);
    expect(isoWeekday(new Date(2026, 11, 27))).toBe(7);
    expect(isoWeekday(new Date(2026, 11, 28))).toBe(1);
  });

  it('the home shortcut and the teacher home open the timetable', () => {
    for (const file of ['ParentTabsNavigator.tsx', 'TeacherTabsNavigator.tsx']) {
      expect(read(`../../navigation/${file}`)).toContain("onOpenTimetable={() => navigation.navigate('Timetable')}");
    }
  });

  it('every string exists in English and Malayalam', () => {
    const files = ['TimetableWeek', 'ParentTimetableScreen', 'TeacherTimetableScreen'];
    const source = files.map((name) => read(`${name}.tsx`)).join('\n');
    const keys = [...source.matchAll(/'(timetable\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    expect(keys.length).toBeGreaterThan(5);
    for (const key of [...keys, 'timetable.week']) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
