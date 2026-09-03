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
  it('[AC 1] hero shows ClassLink brand, flag, and time-based greeting', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const hero = readRelative('../components/ParentHomeHero.tsx');
    expect(home).toContain('ParentHomeHero');
    expect(hero).toContain('app.name');
    expect(hero).toContain('parent.dashboard.greetingMorning');
    expect(hero).toContain('greetingSubtextMl');
  });

  it('[AC 2] KPI stat row shows Marks, Attendance, Study hours', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const stats = readRelative('../components/dashboard/DashboardStatRow.tsx');
    expect(home).toContain('DashboardStatRow');
    expect(stats).toContain('parent.dashboard.stat.marks');
    expect(stats).toContain('parent.dashboard.stat.attendance');
    expect(stats).toContain('parent.dashboard.stat.studyHours');
  });

  it('[AC 3] charts row shows Subject Performance and Recent Tests', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const charts = readRelative('../components/dashboard/DashboardInfoCards.tsx');
    expect(home).toContain('DashboardChartsRow');
    expect(charts).toContain('parent.dashboard.subjectPerformance');
    expect(charts).toContain('parent.dashboard.recentTests');
  });

  it('[AC 4] insight row shows rank and extracurricular activities', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const info = readRelative('../components/dashboard/DashboardInfoCards.tsx');
    expect(home).toContain('DashboardRankCard');
    expect(home).toContain('DashboardActivitiesCard');
    expect(info).toContain('parent.dashboard.rankInClass');
    expect(info).toContain('parent.dashboard.extracurricular');
  });

  it('[AC 5] announcements teaser with View all', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const card = readRelative('../components/dashboard/DashboardAnnouncementsCard.tsx');
    expect(home).toContain('DashboardAnnouncementsCard');
    expect(card).toContain('parent.dashboard.announcementsTitle');
    expect(card).toContain('parent.dashboard.viewAll');
  });

  it('[AC 6] quick actions Timetable, Homework, Fee', () => {
    const home = readRelative('ParentHomeScreen.tsx');
    const quickNav = readRelative('../components/dashboard/DashboardQuickNav.tsx');
    expect(home).toContain('onOpenCalendar');
    expect(home).toContain('onOpenMarks');
    expect(home).toContain('onOpenFees');
    expect(quickNav).toContain('parent.dashboard.quickNav.timetable');
    expect(quickNav).toContain('parent.dashboard.quickNav.homework');
    expect(quickNav).toContain('parent.dashboard.quickNav.fees');
  });
});
