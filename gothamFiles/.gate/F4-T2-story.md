# Story — F4 T2

> Fox-compiled — wave/Robin read this only, not full PRD.

## Mission
[AC 2] Student create requires PrimaryGuardian StudentLink in same transaction; incomplete create rejected.

## Acceptance
- [AC 2] Student create requires PrimaryGuardian StudentLink in same transaction; incomplete create rejected.

## Deliverables
- openapi: `gothamFiles/openapi/f4.yaml`
- backend: `apps/api/src/modules/roster/`
- tests: `apps/api/src/modules/roster/f4-roster.test.ts`

## PRD excerpt
```
# F4 — Admin roster & linkage

## User Story
As an Admin, I want to provision students, LinkedContacts, classes, subjects, ClassTeachers, and TeachingAssignments with PrimaryGuardian required at student create so that the school’s roster is the source of truth under DPDP.

## Acceptance Criteria
1. Admin can create/update/deactivate Teacher and LinkedContact login accounts.
2. Admin can create a Student only when a PrimaryGuardian StudentLink is created in the same transaction; incomplete create is rejected.
3. Exactly one PrimaryGuardian exists per Student at all times when the student is active; reassignment requires new primary consent record.
4. Admin can create classes, divisions, subjects, assign ClassTeacher, and TeachingAssignments (teacher × class/division × subject).
5. Multiple LinkedContacts may be linked to one Student; one LinkedContact may link to many Students.
6. Revoking PrimaryGuardian (or consent withdraw) sets student contact access to **frozen**; staff APIs still work; LinkedContact APIs for that student return 403 until new PrimaryGuardian + consent.
7. LinkedContact responses never include other LinkedContacts’ personal contact details.
8. [edge case] Wrong-adult link can be revoked immediately; prior delivered notifications are not recalled but new access stops.
9. [edge case] Caregiver leave: revoking all StudentLinks for a LinkedContact does not delete student academic history.
10. [edge case] Student create without PrimaryGuardian returns 422 and creates no student row.

## Screens
| Screen | Route | Platform | Components | AC |
|--------|-------|----------|------------|-----|
| Students roster | `/admin/students` | Admin web | AppShell, DataTable, Button primary, Form modal (student + inline PrimaryGuardian pick/create), Badge status, ConfirmDialog (primary reassignment), ErrorState, Toast | 2–3, 6, 10 |
| Contacts & accounts | `/admin/contacts` | Admin web | AppShell, DataTable (Teachers + LinkedContacts tabs), Form modal (account create/deactivate), StudentLink panel (multi-link, revoke), ConfirmDialog (revoke primary / wrong-adult), ErrorState | 1, 5, 7–9 |
| Classes & subjects | `/admin/classes` | Admin web | AppShell, DataTable (classes → divisions nested), Form modal (class/division/subject CRUD), ErrorState | 4 |
| Staff assignments | `/admin/assignments` | Admin web | AppShell, DataTable (ClassTeacher + TeachingAssignment rows), Form modal (teacher × class/division × subject), ErrorState | 4 |

## Edge Cases & Error States
- 8–10. [edge case] Wrong link, caregiver revoke, blocked create without primary
- [note] Mid-year class move — candidate for later AC if Bruce expands

## Security
- [x] Auth required: Y — Admin
- [x] Auth scope: admin only for writes; read scopes per F3
- [x] Input fields at risk: PII names, phones, emails, student demographics
- [x] Sensitive data in response: Y — student + contact PII
- [x] File upload involved: N (v1)
- [x] Rate limiting needed: Y — bulk provision if added
- [x] OWASP relevance: IDOR, SQLi
- [x] Concurrent access risk: Y — PrimaryGuardian uniqueness; use transaction/constraint

## Feature flag
```

## STOP WHEN
Task scope done, lint-clean, no yaml edits.

## DO NOT
Extra scope, abstractions, project-status.yml flags.
