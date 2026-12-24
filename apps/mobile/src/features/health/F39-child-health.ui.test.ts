import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { addDaysIso, isPhone, moveUp, readContacts } from './health-form';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F39 — Child health and emergency details (mobile)', () => {
  it('drops empty contact rows and refuses half-filled ones or a wrong number', () => {
    const radha = { name: ' Radha ', relation: 'Aunt', phone: '+91 98470 12345' };
    const empty = { name: '', relation: ' ', phone: '' };
    expect(readContacts([radha, empty])).toEqual([{ ...radha, name: 'Radha' }]);
    expect(readContacts([empty])).toEqual([]);
    expect(readContacts([{ ...radha, relation: '' }])).toBeNull();
    expect(readContacts([{ ...radha, phone: '12 34' }])).toBeNull();
    expect(isPhone('call me 98470 12345')).toBe(false);
  });

  it('moves a contact up in the calling order', () => {
    expect(moveUp(['a', 'b', 'c'], 2)).toEqual(['a', 'c', 'b']);
  });

  it('counts days across months', () => {
    expect(addDaysIso('2026-06-30', 1)).toBe('2026-07-01');
    expect(addDaysIso('2026-12-31', 89)).toBe('2027-03-30');
  });

  it('asks before stopping a medicine, and says who sees the details', () => {
    expect(read('ParentHealthScreen.tsx').match(/void stop\(/g)).toHaveLength(1);
    for (const screen of ['ParentHealthScreen.tsx', 'HealthDetailsScreen.tsx']) {
      expect(read(screen)).toContain("t('parent.health.whoSees')");
    }
  });

  it('every string exists in English and Malayalam', () => {
    const source = readdirSync(__dirname)
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))
      .map(read)
      .join('\n');
    const keys = [...source.matchAll(/'((?:parent|teacher|health|common)\.[a-zA-Z._]+)'/g)].map((m) => m[1]!);
    for (const field of ['allergies', 'conditions', 'instructions']) keys.push(`health.${field}`, `parent.health.hint.${field}`);
    for (const outcome of ['resting', 'class', 'home', 'doctor']) keys.push(`health.outcome.${outcome}`);
    for (const state of ['later', 'now', 'stopped', 'over']) keys.push(`parent.health.state.${state}`);
    for (const code of ['BAD_DATE', 'TOO_MANY']) keys.push(`parent.health.error.${code}`);
    for (const field of ['name', 'dose', 'when']) keys.push(`parent.health.medicine.${field}`, `parent.health.medicine.${field}Hint`);
    keys.push('health.tab', 'teacher.attendance.alert', 'parent.myData.record.health', 'parent.myData.record.healthDetails');
    expect(keys.length).toBeGreaterThan(60);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
