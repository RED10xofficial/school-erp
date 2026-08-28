# F12 — School calendar & teacher notes — Execution packet

> PRD: `F12-calendar.md`

## Mission

Official school/class calendar events for LinkedContacts; teacher private notes never exposed to parents.

## Done when

- [AC 1] Admin creates published official events (school/class/division scope).
- [AC 2] LinkedContact sees official events for active child's school/class/division.
- [AC 3] Teacher CRUD private notes scoped to self only.
- [AC 4–5] Private note routes separate; no publish/audience on note endpoints.
- [AC 6] Past class events remain visible (v1: no enrollment-date filter).

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f12.yaml` |
| Backend | `apps/api/src/modules/calendar/` |
| Admin web | `/admin/calendar` |
| Mobile parent | `/parent/calendar` via More tab |
| Mobile teacher | teacher calendar + private notes |
| i18n | `packages/i18n` — `calendar.*`, `admin.calendar.*`, `teacher.calendar.*`, `parent.calendar.*` |
| Tests | `apps/api/src/modules/calendar/f12-calendar.test.ts` |

## STOP WHEN

All AC tests green, surfaces wired, Fox `--verify` PASS, Bruce demo *I approve*.
