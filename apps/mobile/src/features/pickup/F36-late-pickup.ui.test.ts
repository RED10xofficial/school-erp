import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { photoAddress } from '../../lib/photo-address';
import { timeToLocalDate, toTime } from '../../lib/dates';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F36 — Late arrival, early pickup, low attendance (mobile)', () => {
  it('keeps unsaved marks on screen when saving fails', () => {
    const screen = read('../attendance/TeacherAttendanceScreen.tsx');
    expect(screen).toContain('{saveError ? <Notice message={saveError} /> : null}');
    expect(screen).not.toContain("setError(t('teacher.attendance.error.submit'))");
  });

  it('sends the arrival time with every mark', () => {
    const screen = read('../attendance/TeacherAttendanceScreen.tsx');
    expect(screen).toContain('late_at: marks[row.student_id]!.lateAt');
    expect(screen).toContain('late_at: next.lateAt');
  });

  it('only offers the request to a guardian the office allows, and asks before cancelling', () => {
    const screen = read('ParentPickupScreen.tsx');
    expect(screen).toContain('{view?.allowed ? (');
    expect(screen.match(/void cancel\(/g)).toHaveLength(1);
  });

  it('asks before a person is removed, and shows the list only to a guardian who may collect (F53)', () => {
    const screen = read('PickupPeopleScreen.tsx');
    expect(screen).toContain('{view?.allowed ? (');
    expect(screen.match(/void remove\(/g)).toHaveLength(1);
  });

  it('shows a photo without writing a file, also a large one (F53)', () => {
    const bytes = Uint8Array.from({ length: 20_000 }, (_, i) => i % 256);
    const address = photoAddress('image/jpeg', bytes);
    expect(address.startsWith('data:image/jpeg;base64,')).toBe(true);
    expect(new Uint8Array(Buffer.from(address.split(',')[1]!, 'base64'))).toEqual(bytes);
  });

  it('turns a time into a date and back', () => {
    for (const time of ['00:00', '09:05', '23:59']) expect(toTime(timeToLocalDate(time))).toBe(time);
  });

  it('every string exists in English and Malayalam', () => {
    const source = [
      'ParentPickupScreen.tsx',
      'PickupRequestScreen.tsx',
      'PickupPeopleScreen.tsx',
      'AddPickupPersonScreen.tsx',
      'PersonPhoto.tsx',
      '../attendance/LowAttendanceNotice.tsx',
      '../attendance/LeavingEarlyCard.tsx',
      '../attendance/TeacherAttendanceScreen.tsx',
      '../attendance/ParentAttendanceScreen.tsx',
    ]
      .map(read)
      .join('\n');
    const keys = [...source.matchAll(/'((?:parent|teacher|attendance)\.[a-zA-Z._]+)'/g)].map((m) => m[1]!);
    for (const code of ['BAD_DATE', 'EXISTS', 'NOT_ALLOWED']) keys.push(`parent.pickup.error.${code}`);
    for (const code of ['NOT_ALLOWED', 'BAD_PHOTO', 'TOO_MANY']) keys.push(`parent.pickupPeople.error.${code}`);
    keys.push('parent.pickup.error.PERSON_GONE', 'parent.myData.record.pickupPeople', 'parent.myData.kept.untilRemoved');
    for (const status of ['pending', 'approved', 'declined', 'cancelled', 'collected']) {
      keys.push(`parent.pickup.status.${status}`);
    }
    keys.push('parent.myData.record.pickups');
    expect(keys.length).toBeGreaterThan(50);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
