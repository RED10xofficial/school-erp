# Story — F9 T4

> Fox-compiled — wave/Robin read this only, not full PRD.

## Mission
[AC 4] ClassTeacher may read draft/overview across subjects for main class but cannot publish another teacher’s subject without TeachingAssignment.

## Acceptance
- AC 4

## Deliverables
- openapi: `gothamFiles/openapi/f9.yaml`
- tests: `apps/api/src/modules/marks/f9-marks.test.ts`

## PRD excerpt
```
# F9 — Marks & reports publish

## User Story
As a SubjectTeacher, I want to enter marks/reports as drafts and publish when ready so that LinkedContacts only see finalized results.

## Acceptance Criteria
1. Teacher with TeachingAssignment can create/update **draft** marks/reports for students in that assignment.
2. LinkedContacts cannot read draft marks (API returns 404/403).
3. Teacher with assignment can **Publish** a draft set; afterward LinkedContacts of those students (non-frozen) can read results.
4. ClassTeacher may read draft/overview across subjects for main class but cannot publish another teacher’s subject without TeachingAssignment.
5. Publish and unpublish/correction actions are audited; status change notifies LinkedContacts when visibility changes.
6. [edge case] Partial publish (one subject) is allowed; UI/API labels published vs not for other subjects.
7. [edge case] After freeze, LinkedContacts cannot see newly published results; staff retain access.
8. [edge case] Teacher without TeachingAssignment receives 403 on draft write/publish.

## Screens
- teacher/marks → `/teacher/marks` · AC: 1, 3–6, 8
- parent/marks → `/parent/marks` · AC: 2–3, 7

## Edge Cases & Error States
- 6–8. [edge case] Partial publish, freeze, scope
- [note] Report PDF upload — if R2 used, add file ACs in implementation

## Security
- [x] Auth required: Y — TeachingAssignment write; LinkedContact read after publish
- [x] Auth scope: assignment / link / admin
- [x] Input fields at risk: scores, feedback text
- [x] Sensitive data in response: Y — marks about minor
- [x] File upload involved: Y if report files — R2; else N for numeric-only v1
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: Y — publish race; use status transition guard

## Feature flag
- Required: N

## Out of Scope (this feature)
- AI interpretation of marks (F16)
- Public marksheets without login

```

## STOP WHEN
Task scope done, lint-clean, no yaml edits.

## DO NOT
Extra scope, abstractions, project-status.yml flags.
