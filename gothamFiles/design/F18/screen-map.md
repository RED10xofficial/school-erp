# F18 — Parent home dashboard — Screen map

> Visual reference: `apps/mobile/src/assets/ref-parent-home.png`

| Screen | Route / shell | AC |
|--------|---------------|-----|
| Parent home | `ParentShell` tab `home` → `ParentHomeScreen` | 1–6 |

## Layout (top → bottom)

1. **Hero** (`ParentHomeHero`) — brand + flag + greeting + ML subtext · AC 1
2. **KPI stat row** (`DashboardStatRow`) — Marks · Attendance · Study hours · AC 2
3. **Charts row** (`DashboardChartsRow`) — Subject performance · Recent tests · AC 3
4. **Insight row** — `DashboardRankCard` · `DashboardActivitiesCard` · AC 4
5. **Announcements** (`DashboardAnnouncementsCard`) — max 3 + View all · AC 5
6. **Quick nav** (`DashboardQuickNav`) — Timetable · Homework · Fee · AC 6

## Deep links

| Control | Target |
|---------|--------|
| Marks stat / Homework quick nav | `goToNav('marks')` |
| Attendance stat | `goToNav('attendance')` |
| Timetable quick nav | `goToNav('calendar')` |
| Fee quick nav | `goToNav('fees')` |
| Announcement row / View all | `goToNav('announcements')` |

## Tokens
Glass panels, `colors.primaryBrand` / `primaryAccent`, `spacing.md` gaps, `fonts.semibold` KPI values — per DESIGN_SYSTEM.
