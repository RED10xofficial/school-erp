import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F35 — Parent–teacher meetings (mobile)', () => {
  const FILES = [
    'ParentMeetingsScreen',
    'MeetingTeacherCard',
    'TeacherMeetingsScreen',
    'TeacherMeetingScreen',
    'TeacherMeetingOutcomeScreen',
  ];

  it('asks before booking or cancelling', () => {
    const screen = read('ParentMeetingsScreen.tsx');
    expect(screen).toContain('onPick={(time) => ask(meeting, teacher, time)}');
    expect(screen).toContain('onCancel={() => ask(meeting, teacher, null)}');
    expect(screen.match(/void change\(/g)).toHaveLength(1);
  });

  it('tells the teacher that the family reads the note', () => {
    expect(read('TeacherMeetingOutcomeScreen.tsx')).toContain("t('teacher.meetings.familyReads')");
  });

  it('every string exists in English and Malayalam', () => {
    const source = FILES.map((name) => read(`${name}.tsx`)).join('\n');
    const keys = [...source.matchAll(/'((?:(?:parent|teacher)\.)?meetings\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    keys.push('meetings.tab', 'parent.myData.record.meetings');
    for (const code of ['SLOT_TAKEN', 'CLASH', 'TOO_LATE', 'CLOSED', 'NOT_FOUND', 'save']) {
      keys.push(`parent.meetings.error.${code}`);
    }
    for (const code of ['NOT_FOUND', 'CLOSED', 'TOO_EARLY', 'save']) keys.push(`teacher.meetings.error.${code}`);
    expect(keys.length).toBeGreaterThan(40);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
