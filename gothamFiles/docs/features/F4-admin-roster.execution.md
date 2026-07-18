# F4 — Admin roster & linkage — Execution packet

> Compact anchor for LEAN loops. PRD: `F4-admin-roster.md`.

## Mission

Admin-only roster CRUD: students (with mandatory PrimaryGuardian in same transaction), LinkedContact/Teacher accounts, classes/divisions/subjects, and staff assignments — DPDP-safe linkage invariants enforced at DB + API.

## Done when

- [AC 1] Admin can create/update/deactivate Teacher and LinkedContact login accounts.
- [AC 2] Student create requires PrimaryGuardian StudentLink in same transaction; incomplete create rejected.
- [AC 3] Exactly one PrimaryGuardian per active student; reassignment requires new consent record.
- [AC 4] Admin can CRUD classes, divisions, subjects, ClassTeachers, TeachingAssignments.
- [AC 5] Many LinkedContacts ↔ many Students via StudentLinks.
- [AC 6] Primary revoke/consent withdraw freezes LinkedContact access (403) until new primary + consent.
- [AC 7] LinkedContact API responses omit other contacts' PII.
- [AC 8] Wrong-adult link revocable immediately; prior notifications not recalled.
- [AC 9] Revoking all links for a contact does not delete student academic history.
- [AC 10] Student create without PrimaryGuardian → 422, no student row.

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f4.yaml` |
| Backend | `apps/api/src/modules/roster/` |
| Database | `packages/db/migrations/` (F4 entities per DATABASE.md) |
| Frontend | `apps/admin/src/routes/` — Students, Contacts, Classes, Assignments pages |
| Tests | `apps/api/src/modules/roster/f4-roster.test.ts` |

## Security touch

Admin-only writes; PII at input/output; PrimaryGuardian uniqueness via transaction + DB constraint; IDOR on student/contact IDs; rate-limit bulk endpoints if added.

## STOP WHEN

All AC tests green, OpenAPI routes implemented, admin CRUD screens wired, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Parent self-signup (out of scope)
- Multi-school tenancy
- Attendance/chat content (F6+)
- Mobile roster UI (admin web only)
