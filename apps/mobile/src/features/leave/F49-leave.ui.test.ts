import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const src = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url).href), 'utf8');
const apply = src('./ParentLeaveApplyScreen.tsx');
const list = src('./ParentLeaveListScreen.tsx');
const teacher = src('./TeacherLeaveScreen.tsx');
const certificates = src('./LeaveCertificatesScreen.tsx');

describe('F49 leave improvements (phone)', () => {
  it('offers half a day only for a leave of one day, and sends a whole day otherwise', () => {
    expect(apply).toContain('{oneDay ? (');
    expect(apply).toContain("day_part: oneDay ? dayPart : 'full'");
  });

  it('says who can open a certificate and when it is deleted, wherever one is added', () => {
    for (const screen of [apply, certificates]) expect(screen).toContain("t('leave.certificate.hint')");
    expect(en['leave.certificate.hint']).toMatch(/class teacher.*30 days/s);
    expect(ml['leave.certificate.hint']).toContain('30');
    expect(list).toContain("t('leave.certificate.until'");
  });

  it('does not ask a parent about photos of children (that list is for teachers)', () => {
    for (const screen of [apply, certificates]) expect(screen).toContain('photoNote={false}');
  });

  it('offers adding a certificate for as long as the server allows it', () => {
    expect(list).toContain('{row.can_change_certificates ? (');
  });

  it('shows the class teacher the answered requests too, without the answer buttons', () => {
    expect(teacher).toContain("(['pending', 'recent'] as const)");
    expect(teacher).toContain('<FileList files={row.certificates} />');
    expect(teacher).toMatch(/row\.status === 'pending' \? \(\s*<View style=\{styles\.actions\}>/);
  });

  it('shows half a day in the register, the calendar and on the home screen', () => {
    for (const path of [
      '../attendance/TeacherAttendanceScreen.tsx',
      '../attendance/AttendanceMonthCalendar.tsx',
      '../dashboard/StudentReportCard.tsx',
      '../staff-leave/CoverClassScreen.tsx',
    ]) {
      expect(src(path), path).toContain('attendance.halfLeave.');
    }
  });
});
