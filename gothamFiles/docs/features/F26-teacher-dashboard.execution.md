# F26 — Teacher dashboard — Execution packet

> Compact anchor for LEAN loops. PRD: `F26-teacher-dashboard.md`. Design ref: `gothamFiles/design/refs/teacher-dashboard-ref.jpg`.

## Mission

Mobile Teacher mode home: aggregated class dashboard with quick actions, charts, attention list, schedule teaser, and announcements — mirrors parent home (F18) pattern for staff.

## Done when

- [AC 1–13] See PRD acceptance criteria
- OpenAPI `f26.yaml` documents `GET /v1/teacher/dashboard`
- Fox `--verify` PASS on teacher dashboard tests
- Bruce demo *I approve* — **2026-08-31** (`gothamFiles/.approvals/F26.demo`)

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f26.yaml` |
| Backend | `apps/api/src/modules/teacher/dashboard-builder.ts`, `routes.ts` |
| Mobile | `apps/mobile/src/screens/TeacherDashboardScreen.tsx`, `components/teacher-dashboard/*` |
| Nav | `apps/mobile/src/navigation/teacherNav.ts` — `dashboard` tab first |
| i18n | `packages/i18n/src/locales/{en,ml}/common.json` — `teacher.dashboard.*`, `teacher.tab.dashboard` |
| Tests | `apps/api/src/modules/teacher/f-teacher-dashboard.test.ts` — 2/2 green 2026-08-31 |
| Design | `gothamFiles/.gate/ad-hoc-image-map.json` |

## Security touch

Teacher mode + session auth; `division_id` must be in caller’s ClassTeacher or TeachingAssignment set; student names in attention list scoped to selected division only.

## STOP WHEN

All AC tests green, i18n EN+ML, mobile dashboard default tab, Fox verify PASS, Bruce demo approved.

## DO NOT

- Block on formal timetable module (derived schedule OK for v1)
- Duplicate admin web dashboard
- Store dashboard aggregates in KV (compose on read)

## Status (2026-08-31)

| Item | State |
|------|--------|
| Backend aggregate | shipped |
| Mobile screen + nav | shipped |
| i18n EN + ML | shipped |
| OpenAPI | this packet |
| Demo approval | **approved** 2026-08-31 |
| Real timetable | future feature |
