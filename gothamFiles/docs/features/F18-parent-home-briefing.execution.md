# F18 — Parent home dashboard — Execution packet

> PRD: `F18-parent-home-briefing.md`. Screen map: `gothamFiles/design/F18/screen-map.md`. Ref: `apps/mobile/src/assets/ref-parent-home.png`.

## Mission
Rebuild LinkedContact home to match the ClassLink reference mock — full glass dashboard with KPIs, charts, rank/activities, announcements, and quick actions.

## Done when
- [AC 1] Hero matches reference (brand, flag, greeting, ML subtext).
- [AC 2] Three KPI stat cards with API values and encouragement subtext.
- [AC 3] Subject Performance + Recent Tests charts always visible with empty states.
- [AC 4] Rank + Extra-Curricular row always visible with placeholders when empty.
- [AC 5] Teachers' Announcements teaser (3 max) + View all.
- [AC 6] Timetable · Homework · Fee quick-action pills wired.

## Deliverables

| Layer | Path |
|-------|------|
| API payload | `apps/api/src/modules/parent/dashboard-builder.ts` |
| Mobile shell | `ParentHomeScreen.tsx`, dashboard components under `components/dashboard/` |
| Ref asset | `apps/mobile/src/assets/ref-parent-home.png` |
| OpenAPI | `gothamFiles/openapi/f18.yaml` |
| Tests | `F18-parent-home.ui.test.ts`, `f18-parent-briefing.test.ts` |

## STOP WHEN
On-device home matches reference layout and all six AC regions render with live or empty-state data.

## DO NOT
- Change bottom tab bar structure (F5)
- Add features not shown on reference (e.g. Services in quick nav row)
