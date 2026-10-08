# F19 — Parent attendance glass calendar — Execution packet

> Compact anchor for LEAN loops. PRD: `F19-parent-attendance-calendar.md`.

## Mission
Replace the parent attendance list with a liquid-glass month calendar showing per-day attendance borders and leave entry on future dates.

## Done when
> Fox syncs each bullet to `gothamFiles/.gate/F19-tasks.json` — all must `passes: true` before demo.

- [AC 1] Month calendar renders with date cells color-bordered by attendance status.
- [AC 2] Past dates show present (green), absent (red), leave (amber), unmarked (gray).
- [AC 3] Future dates are bare but tappable — tapping opens F11 leave application flow with date prefilled.
- [AC 4] Month navigation (prev/next) works smoothly.

## Deliverables
| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f19.yaml` (month query on linked-contact attendance) |
| Backend | `apps/api/src/modules/attendance/routes.ts`, `attendance-store.ts` |
| Mobile | `apps/mobile/src/screens/ParentAttendanceScreen.tsx`, calendar components under `apps/mobile/src/components/` |
| Tests | `apps/api/src/modules/attendance/f19-attendance-calendar.test.ts`, mobile UI test |

## Security touch
LinkedContact session + active child; 403 frozen; no cross-student data in month payload.

## STOP WHEN
All AC tests green + month query documented in OpenAPI + calendar demo on device.

## DO NOT
- Teacher calendar or yearly summary
- Show pending leave as `leave` status on calendar
- Scope beyond PRD
