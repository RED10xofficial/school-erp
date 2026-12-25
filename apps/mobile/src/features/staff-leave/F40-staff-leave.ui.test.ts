import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import type { Cover } from '../../api/staff-leave';
import { byDate, changesOn, classesOf } from './covers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

const cover = (date: string, division_id: string, start: string): Cover => ({
  date,
  key: `${division_id}:${start}`,
  kind: 'lesson',
  division_id,
  class_label: `Class ${division_id}`,
  start,
  end: '',
  subject_name: 'Maths',
  absent_name: 'Biju',
});

describe('F40 — Staff leave and substitutes (mobile)', () => {
  const rows = [cover('2026-06-01', 'a', '09:00'), cover('2026-06-01', 'b', '10:00'), cover('2026-06-01', 'a', '11:00'), cover('2026-06-02', 'a', '09:00')];

  it('groups lessons by day and offers each class once', () => {
    expect(byDate(rows).map((d) => [d.date, d.rows.length])).toEqual([['2026-06-01', 3], ['2026-06-02', 1]]);
    expect(classesOf(byDate(rows)[0]!.rows).map((c) => c.division_id)).toEqual(['a', 'b']);
  });

  it('shows families the changes of one day, also with an older server', () => {
    const change = { date: '2026-06-01', start: '09:00', end: '09:40', subject_name: 'Maths', teacher_name: 'Biju', substitute_name: 'Anu' };
    expect(changesOn([change, { ...change, date: '2026-06-02' }], '2026-06-01')).toEqual([change]);
    expect(changesOn(undefined, '2026-06-01')).toEqual([]);
  });

  it('asks before withdrawing, and shows a substitute nothing about health', () => {
    expect(read('OwnLeaveScreen.tsx').match(/void withdraw\(/g)).toHaveLength(1);
    const attendance = read('../attendance/TeacherAttendanceScreen.tsx');
    expect(attendance).toContain('{!cover && date === todayIso() ? <LeavingEarlyCard /> : null}');
    expect(read('CoverClassScreen.tsx')).not.toMatch(/health/i);
  });

  it('every string exists in English and Malayalam', () => {
    const source = [
      ...readdirSync(__dirname).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.')).map(read),
      ...['StaffLeavePage', 'StaffLeaveTab', 'SubstitutesTab', 'StaffLeaveFormPanel', 'StaffLeaveAnswerPanel', 'AllowancesPanel'].map(
        (page) => read(`../../../../admin/src/routes/${page}.tsx`),
      ),
    ].join('\n');
    const keys = [
      ...source.matchAll(/'((?:parent|teacher|common|staffLeave|admin|roster|timetable|attendance)\.[a-zA-Z._]+)'/g),
    ].map((m) => m[1]!);
    for (const type of ['casual', 'sick', 'other']) keys.push(`staffLeave.type.${type}`, `staffLeave.short.${type}`);
    for (const s of ['pending', 'approved', 'rejected', 'cancelled']) keys.push(`staffLeave.status.${s}`);
    for (const s of ['present', 'absent', 'leave', 'unmarked']) keys.push(`teacher.attendance.status.${s}`);
    for (const code of ['BAD_DATE', 'NO_SCHOOL_DAY', 'OVERLAP', 'CLOSED', 'NOT_FREE', 'NOT_FOUND', 'save']) keys.push(`admin.staffLeave.error.${code}`);
    for (const code of ['BAD_DATE', 'NO_SCHOOL_DAY', 'OVERLAP', 'save']) keys.push(`teacher.ownLeave.error.${code}`);
    keys.push('admin.staffLeave.tab.leave', 'admin.staffLeave.tab.substitutes', 'admin.attendance.changedBy.substitute', 'roster.nav.staffLeave');
    expect(keys.length).toBeGreaterThan(90);
    for (const key of keys) {
      for (const [name, texts] of Object.entries({ en, ml } as unknown as Record<string, Record<string, string>>)) {
        expect(texts[key] ?? (texts[`${key}_one`] && texts[`${key}_other`]), `${name} ${key}`).toBeTruthy();
      }
    }
  });
});
