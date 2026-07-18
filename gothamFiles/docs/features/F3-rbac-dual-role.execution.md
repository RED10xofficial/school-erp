# F3 — RBAC & dual-role mode — Execution packet

> Compact anchor for LEAN loops. PRD: `F3-rbac-dual-role.md`.

## Mission

Explicit role capabilities (Admin, Teacher, LinkedContact) and a hard mode switch for users with both Teacher and LinkedContact roles to prevent data mixing.

## Done when

- [AC 1] Every authenticated user has ≥1 capability (Admin/Teacher/LinkedContact).
- [AC 2] Admin routes → 403 for Teacher/LinkedContact.
- [AC 3] Teacher routes → 403 for LinkedContact-only.
- [AC 4] Dual-role users must select mode after login.
- [AC 5] Cross-mode API access → 403.
- [AC 6] Mode switch requires explicit action + audit log.
- [AC 7] Deep link blocks/forces mode switch if in wrong mode (IDOR).
- [AC 8] Push for own-child while in Teacher mode doesn't auto-open without mode switch.

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f3.yaml` (Mode switch API) |
| Backend | `apps/api/src/modules/auth/` (RBAC middleware, mode switch logic) |
| Frontend | `apps/mobile` ModeSelect screen + deep link guards (teacher/parent only) |
| Tests | `apps/api/src/modules/auth/f3-rbac.test.ts` |

## Security touch

IDOR protection via strict mode boundaries; session-scoped active mode; concurrent tab scope limits.

## STOP WHEN

All AC tests green, OpenAPI routes implemented, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Roster CRUD (F4)
- Unified home without mode switch