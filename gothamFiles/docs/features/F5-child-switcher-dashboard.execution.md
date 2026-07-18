# F5 — LinkedContact child switcher & dashboard shell — Execution packet

> Compact anchor for LEAN loops. PRD: `F5-child-switcher-dashboard.md`. Screen map: `gothamFiles/design/F5/screen-map.md`.

## Mission

Mobile LinkedContact flow: list/search linked children, persist **active child** on session, show dashboard shell with placeholder sections — foundation for F6/F7/F9 parent screens.

## Done when

- [AC 1] LinkedContact with exactly one active StudentLink skips switcher and lands on that child’s dashboard.
- [AC 2] LinkedContact with more than one active StudentLink sees a switcher listing those children before the dashboard.
- [AC 3] Selecting a child sets an active-child context used by subsequent LinkedContact screens.
- [AC 4] When StudentLink count > 12 (or configured threshold), switcher provides search/filter (not only a static grid).
- [AC 5] Dashboard shell shows placeholders/sections for overall score, attendance summary, timetable, and entry points to chat/fees/etc.
- [AC 6] Frozen student does not appear as selectable; if all children frozen, show Admin-contact empty state.
- [AC 7] High-N orphanage list pages/filters without loading unbounded full list in one request.
- [AC 8] Attempting to set active child to a student without an active StudentLink returns 403.

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f5.yaml` |
| Backend | `apps/api/src/modules/parent/` (children list, active-child, dashboard shell) |
| Session | `apps/api/src/modules/auth/session-store.ts` — `activeStudentId` on session |
| Mobile | `apps/mobile/src/navigation/ParentStack.tsx`, screens `ParentSwitch`, `ParentHome`, components `ChildSwitcher*` |
| i18n | `packages/i18n/locales/{en,ml}/` — `parent.*` keys |
| Tests | `apps/api/src/modules/parent/f5-parent.test.ts` |

## Security touch

LinkedContact mode + session auth; list scoped to caller’s StudentLinks only; active-child PUT validates link; frozen/revoked → 403; search query sanitized server-side; no other contacts’ PII in list.

## STOP WHEN

All AC tests green, OpenAPI routes implemented, mobile ParentStack + tabs wired, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Wire live attendance/marks/chat/fees (F6/F7/F9/F14)
- Admin web parent UI
- Change Teacher mode navigation beyond placeholder tabs
- Netflix-style visual redesign (deferred)
