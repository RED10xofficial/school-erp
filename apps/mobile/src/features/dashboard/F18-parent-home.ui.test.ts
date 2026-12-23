import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readRelative(relativePath: string) {
  return readFileSync(path.join(__dirname, relativePath), 'utf8');
}

describe('F18 — Parent home dashboard (AC 1–6)', () => {
  it('[AC 1] home shows brand, flag and the active student, with no greeting', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const hero = readRelative('ParentHomeHero.tsx');
    const report = readRelative('StudentReportCard.tsx');
    expect(home).toContain('<ParentHomeHero');
    expect(hero).toContain('app.name');
    expect(hero).toContain('IndiaFlag');
    expect(report).toContain('child.display_name');
    expect(hero + report).not.toContain('greeting');
  });

  it('[AC 2] report card shows Marks, Attendance, Study hours and today', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const report = readRelative('StudentReportCard.tsx');
    expect(home).toContain('<StudentReportCard');
    expect(report).toContain('parent.dashboard.stat.marks');
    expect(report).toContain('parent.dashboard.stat.attendance');
    expect(report).toContain('parent.dashboard.stat.studyHours');
    expect(report).toContain('briefing.today_attendance');
  });

  it('[AC 3] marks section shows Subject Performance and Recent Tests', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const info = readRelative('DashboardInfoCards.tsx');
    expect(home).toContain('<DashboardMarksSection');
    expect(info).toContain('parent.dashboard.subjectPerformance');
    expect(info).toContain('parent.dashboard.recentTests');
  });

  it('[AC 4] shows class band (never an exact rank) and extracurricular activities', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const info = readRelative('DashboardInfoCards.tsx');
    expect(home).toContain('<DashboardActivitiesCard');
    expect(info).toContain('<DashboardRankCard');
    expect(info).toContain('parent.dashboard.bandTitle');
    expect(info).not.toContain('rankInClass');
    expect(info).toContain('parent.dashboard.extracurricular');
  });

  it('[AC 5] announcements teaser with View all', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const card = readRelative('DashboardAnnouncementsCard.tsx');
    expect(home).toContain('DashboardAnnouncementsCard');
    expect(card).toContain('parent.dashboard.announcementsTitle');
    expect(card).toContain('parent.dashboard.viewAll');
  });

  it('[AC 6] quick actions Timetable, Homework, Fee', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const quickNav = readRelative('DashboardQuickNav.tsx');
    expect(home).toContain('onTimetable={onOpenTimetable}');
    expect(home).toContain('onHomework={onOpenHomework}');
    expect(home).toContain('onOpenFees');
    expect(quickNav).toContain('parent.dashboard.quickNav.timetable');
    expect(quickNav).toContain('parent.dashboard.quickNav.homework');
    expect(quickNav).toContain('parent.dashboard.quickNav.fees');
  });
});
