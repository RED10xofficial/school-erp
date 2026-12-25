import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import type { ChildToday } from '../../api/inbox';
import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { todayRows } from '../dashboard/today-rows';
import { targetOf } from '../inbox/inbox-pages';

const src = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url).href), 'utf8');
const EN = en as Record<string, string>;
const ML = ml as Record<string, string>;

describe('F55 class diary (phone)', () => {
  it('has every text in both languages', () => {
    const screens = ['ParentDiaryScreen', 'TeacherDiaryClassesScreen', 'TeacherDiaryScreen'].map((n) => src(`${n}.tsx`)).join('\n');
    const keys = [...screens.matchAll(/'(diary\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    for (const kind of ['taught', 'bring']) keys.push(`diary.${kind}`, `diary.field.${kind}`, `diary.hint.${kind}`);
    for (const code of ['BAD_DATE', 'NO_SCHOOL', 'NOT_ASSIGNED']) keys.push(`diary.error.${code}`);
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      expect(EN[key], key).toBeTruthy();
      expect(ML[key], key).toMatch(/[\u0D00-\u0D7F]{3}/);
    }
  });

  it('shows what to bring on the home page, above homework', () => {
    const data: ChildToday = {
      today: '2026-07-01',
      bring: [
        { date: '2026-07-02', subject_name: 'Maths', text: 'Graph book' },
        { date: '2026-07-02', subject_name: null, text: 'Sports uniform' },
      ],
      homework: { count: 1, items: [{ id: '1', title: 'Page 12', subject_name: 'Maths', due_on: '2026-07-02' }] },
      bus: null,
      events: [],
      meetings: [],
      fees: null,
      new_count: 0,
    };
    const t = (key: string, values: Record<string, unknown> = {}) =>
      (EN[key] ?? key).replace(/{{(\w+)}}/g, (_, name: string) => String(values[name]));
    const rows = todayRows(data, t, 'en');
    expect(rows.map((r) => r.target)).toEqual(['Diary', 'Homework']);
    expect(rows[0]!.lines).toEqual(['Maths: Graph book · tomorrow', 'Sports uniform · tomorrow']);
    // An older server does not send it.
    expect(todayRows({ ...data, bring: undefined }, t, 'en').map((r) => r.target)).toEqual(['Homework']);
  });

  it('a tapped alert opens the diary', () => {
    expect(src('../notifications/usePush.ts')).toContain("  'diary',");
    expect(src('../../navigation/ParentNavigator.tsx')).toContain("diary: 'Diary',");
    expect(targetOf({ id: 'a', kind: 'homework', at: '', pinned: false, is_new: true, type: 'alert', alert: 'bring' })).toBe('Diary');
  });
});
