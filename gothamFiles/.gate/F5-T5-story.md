# Story — F5 T5

> Fox-compiled — wave/Robin read this only, not full PRD.

## Mission
[AC 5] Dashboard shell shows placeholders/sections for overall score, attendance summary, timetable, and entry points to chat/fees/etc.

## Acceptance
- [AC 5] Dashboard shell shows placeholders/sections for overall score, attendance summary, timetable, and entry points to chat/fees/etc.

## Deliverables
- openapi: `gothamFiles/openapi/f5.yaml`
- tests: `apps/api/src/modules/parent/f5-parent.test.ts`

## PRD excerpt
```
# F5 — LinkedContact child switcher & dashboard shell

## User Story
As a LinkedContact, I want to pick which child I am viewing (with search when I have many) and see a dashboard shell so that I work in one child’s context at a time.

## Acceptance Criteria
1. LinkedContact with exactly one active StudentLink skips switcher and lands on that child’s dashboard.
2. LinkedContact with more than one active StudentLink sees a switcher listing those children before the dashboard.
3. Selecting a child sets an active-child context used by subsequent LinkedContact screens.
4. When StudentLink count > 12 (or configured threshold), switcher provides search/filter (not only a static grid).
5. Dashboard shell shows placeholders/sections for overall score, attendance summary, timetable, and entry points to chat/fees/etc. (wired as later features land).
6. Frozen student does not appear as selectable; if all children frozen, show Admin-contact empty state.
7. [edge case] High-N orphanage list pages/filters without loading unbounded full list in one request.
8. [edge case] Attempting to set active child to a student without an active StudentLink returns 403.

## Screens
- child-switcher → `/parent/switch` · AC: 1–4, 6–7
- child-dashboard → `/parent/home` · AC: 5, 8

## Edge Cases & Error States
- 7. [edge case] Search/paging for high N
- 8. [edge case] IDOR active-child
- [note] Netflix-style visuals — design system later

## Security
- [x] Auth required: Y — LinkedContact mode
- [x] Auth scope: user owns StudentLinks only
- [x] Input fields at risk: search query
- [x] Sensitive data in response: Y — child display name, class
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: N

## Feature flag
- Required: N

## Out of Scope (this feature)
- Live marks/attendance data wiring beyond shell (F6/F9)
- AI panel (F16)
```

## STOP WHEN
Task scope done, lint-clean, no yaml edits.

## DO NOT
Extra scope, abstractions, project-status.yml flags.
