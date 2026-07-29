# Story — F8 T5

> Fox-compiled — wave/Robin read this only, not full PRD.

## Mission
[AC 5] Historical announcements remain visible after ClassTeacher reassignment; new creates use the new ClassTeacher.

## Acceptance
- [AC 5] Historical announcements remain visible after ClassTeacher reassignment; new creates use the new ClassTeacher.

## Deliverables
- openapi: `gothamFiles/openapi/f8.yaml`
- tests: `apps/api/src/modules/announcements/f8-announce.test.ts`

## PRD excerpt
```
# F8 — ClassTeacher class announce

## User Story
As a ClassTeacher, I want to announce information to my main class only so that parents of that class receive school notices I am authorized to send.

## Acceptance Criteria
1. ClassTeacher can create an announcement targeted at their main class/division only.
2. LinkedContacts of students in that class (non-frozen) receive/see the announcement.
3. Teacher who is not ClassTeacher of that class receives 403 on create.
4. Announcements for other classes are not creatable by this teacher via this feature.
5. Historical announcements remain visible after ClassTeacher reassignment; new creates use the new ClassTeacher.
6. [edge case] Frozen contacts are skipped; creator sees undeliverable/skipped count ≥ 0.
7. [edge case] Empty body or missing title returns 422.

## Screens
- teacher/announce → `/teacher/announcements` · components: `TeacherMoreScreen`, `TeacherAnnounceList`, `TeacherAnnounceCompose`, `GlassPrimaryButton`, `AuthField`, `Banner`, `EmptyState`, `LoadingState`, `ErrorState` · AC: 1–7
- parent/announcements → `/parent/announcements` · components: `ParentAnnouncementsScreen`, `GlassPanel`, `GlassPressable`, `EmptyState`, `LoadingState`, `ErrorState` · AC: 2, 6

## Edge Cases & Error States
- 6–7. [edge case] Freeze skip count; validation
- [note] Edit/recall after send — append correction in v1 (same as Admin)

## Security
- [x] Auth required: Y — ClassTeacher write; LinkedContact read
- [x] Auth scope: main class only
- [x] Input fields at risk: title, body (XSS)
- [x] Sensitive data in response: Y — announcement text
- [x] File upload involved: N (v1)
- [x] Rate limiting needed: Y
- [x] OWASP relevance: IDOR, XSS
- [x] Concurrent access risk: N

## Feature flag
- Required: N

## Out of Scope (this feature)
- Admin school-wide announce (F10)
- SubjectTeacher announce

## Risk
```

## STOP WHEN
Task scope done, lint-clean, no yaml edits.

## DO NOT
Extra scope, abstractions, project-status.yml flags.
