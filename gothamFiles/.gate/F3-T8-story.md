# Story — F3 T8

> Fox-compiled — wave/Robin read this only, not full PRD.

## Mission
[AC 8] Push for own-child while in Teacher mode doesn't auto-open without mode switch.

## Acceptance
- [AC 8] Push for own-child while in Teacher mode doesn't auto-open without mode switch.

## Deliverables
- tests: `apps/api/src/modules/auth/f3-rbac.test.ts`

## PRD excerpt
```
# F3 — RBAC & dual-role mode

## User Story
As a user who may be both Teacher and LinkedContact, I want explicit role capabilities and a hard mode switch so that I never mix teacher and parent data in one session.

## Acceptance Criteria
1. Every authenticated user has at least one capability: `Admin`, `Teacher`, and/or `LinkedContact`.
2. Admin-only API routes return 403 for Teacher/LinkedContact tokens.
3. Teacher-only routes return 403 for LinkedContact-only users.
4. User with both Teacher and LinkedContact must select a mode after login before accessing role-scoped screens.
5. While in Teacher mode, LinkedContact child APIs return 403; while in LinkedContact mode, teacher write APIs return 403.
6. Mode switch requires an explicit user action and is recorded in audit log.
7. [edge case] Deep link/push targeting LinkedContact resource while in Teacher mode forces mode switch or blocks with 403 — never returns the other mode’s data.
8. [edge case] Push for own-child event while in Teacher mode does not auto-open child data without mode switch confirmation.

## Screens
- mode-select → `/mode` · AC: 4–6
- (mobile) ModeSelect · AC: 4–8

## Edge Cases & Error States
- 7. [edge case] Deep link cannot bypass mode boundary (IDOR)
- 8. [edge case] Push in wrong mode requires switch
- [note] UI copy for mode labels EN/ML

## Security
- [x] Auth required: Y — all roles
- [x] Auth scope: role + active mode
- [x] Input fields at risk: mode switch action
- [x] Sensitive data in response: Y — role flags; never cross-mode payloads
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: Y — mode is session-scoped; parallel tabs must not widen scope

## Feature flag
- Required: N

## Out of Scope (this feature)
- Roster CRUD (F4)
- Unified home without mode switch
```

## STOP WHEN
Task scope done, lint-clean, no yaml edits.

## DO NOT
Extra scope, abstractions, project-status.yml flags.
