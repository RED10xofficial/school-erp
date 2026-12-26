import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { GUEST_HELP, PARENT_HELP, TEACHER_HELP } from './help-topics';

const src = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url).href), 'utf8');
const EN = en as Record<string, string>;
const ML = ml as Record<string, string>;
const ALL = [...GUEST_HELP, ...PARENT_HELP, ...TEACHER_HELP];

describe('F50 help and joining (phone)', () => {
  it('answers every question in both languages, in Malayalam letters', () => {
    for (const { id } of ALL) {
      for (const key of [`help.${id}.q`, `help.${id}.a`]) {
        expect(EN[key], key).toBeTruthy();
        expect(ML[key], key).toMatch(/[\u0D00-\u0D7F]{3}/);
      }
    }
  });

  it('has no text that no help page shows', () => {
    const shown = new Set(ALL.map((topic) => topic.id));
    const written = Object.keys(EN).flatMap((key) => key.match(/^help\.(\w+)\.q$/)?.[1] ?? []);
    expect(written.filter((id) => !shown.has(id))).toEqual([]);
  });

  it('quotes buttons by the words that are on them', () => {
    const quoted: [string, string][] = [
      ['help.join.a', 'join.cta'],
      ['help.leave.a', 'parent.leave.newApplication'],
      ['help.pickup.a', 'parent.pickup.ask'],
      ['help.certificate.a', 'parent.certificates.new'],
      ['help.documents.a', 'parent.documents.send'],
      ['help.meeting.a', 'parent.meetings.book'],
      ['help.tRegister.a', 'teacher.attendance.submit'],
      ['help.tCorrect.a', 'teacher.attendance.saveCorrections'],
      ['help.tDiary.a', 'diary.save'],
      ['help.tDiary.a', 'diary.remove'],
      ['help.homework.a', 'parent.homework.handIn'],
      ['help.materials.a', 'parent.materials.title'],
      ['help.tHomework.a', 'teacher.homework.add'],
      ['help.tHomework.a', 'teacher.homework.handIn'],
      ['help.tMaterials.a', 'teacher.materials.title'],
      ['help.tMaterials.a', 'teacher.materials.add'],
      ['help.tMarks.a', 'teacher.marks.publish'],
      ['help.tMarks.a', 'teacher.marks.saveDraft'],
      ['help.tLeave.a', 'teacher.leave.tab.pending'],
      ['help.tLeave.a', 'teacher.leave.tab.recent'],
      ['help.tOwnLeave.a', 'teacher.ownLeave.apply'],
    ];
    for (const [answer, button] of quoted) {
      expect(EN[answer], answer).toContain(EN[button]);
      expect(ML[answer], answer).toContain(ML[button]);
    }
  });

  it('can be reached before and after signing in', () => {
    expect(src('../auth/LoginScreen.tsx')).toContain('onPress={onHelp}');
    expect(src('../auth/LoginScreen.tsx')).toContain('onPress={onJoin}');
    for (const role of ['Parent', 'Teacher']) {
      const more = src(`../settings/${role}MoreScreen.tsx`);
      expect(more).toContain('onPress={onOpenHelp}');
      expect(more).toContain('<LanguageSwitcher />');
    }
  });

  it('never sends the form by itself, and keeps the sign-in as soon as the code is used', () => {
    const join = src('../join/JoinScreen.tsx');
    expect(join).not.toContain('useEffect');
    expect(join.indexOf('setSessionToken(')).toBeLessThan(join.indexOf('setJoined(body.user)'));
  });

  it('never shows the server\'s own English text while signing in', () => {
    for (const file of ['../auth/LoginScreen.tsx', '../auth/ResetPasswordScreen.tsx', '../auth/ModeSelectScreen.tsx', '../join/JoinScreen.tsx']) {
      expect(src(file), file).not.toContain('error?.message');
    }
  });

  it('keeps developer words and foreign letters out of the texts', () => {
    expect(EN['auth.error.network']).not.toMatch(/pnpm|API/);
    for (const [key, text] of Object.entries(ML)) expect(text, key).not.toMatch(/[\u0400-\u04FF]/);
  });
});
