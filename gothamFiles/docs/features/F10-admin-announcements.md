# F10 — Admin announcements

## User Story
As an Admin, I want to announce to the whole school, a class, a division, an individual student, or teachers so that the right LinkedContacts and staff are informed.

## Acceptance Criteria
1. Admin can create announcements with audience: school | class | division | student | all_teachers | teacher.
2. Non-frozen LinkedContacts of targeted students see the announcement.
3. Frozen contacts are skipped; Admin sees skipped/undeliverable count.
4. Non-Admin receives 403 on create.
5. Student-targeted announcement is visible to all active LinkedContacts of that student.
6. [edge case] Invalid audience reference (unknown class id) returns 422.
7. [edge case] v1 edit after send creates a correction/follow-up announcement linked to original (no silent rewrite of history).

## Screens
- admin/announcements → `/admin/announcements` · Admin web · AppShell, PageLayout, DataTable, SidePanel compose (audience FieldSelect school|class|division|student + scoped pickers), Badge skipped count, Toast, ErrorState · AC: 1, 3–4, 6–7
- admin/announcement-correct → SidePanel on a sent row · correction/follow-up create linked to original (no in-place rewrite) · AC: 7
- parent/announcements → `/parent/announcements` · Mobile · reuse F8 `ParentAnnouncementsScreen` (F21 inbox later) · AC: 2, 5

## Edge Cases & Error States
- 6–7. [edge case] Invalid audience; correction vs rewrite
- [note] Push delivery failures logged for ops

## Security
- [x] Auth required: Y — Admin write; LinkedContact read
- [x] Auth scope: admin / linked student audience
- [x] Input fields at risk: title, body
- [x] Sensitive data in response: Y
- [x] File upload involved: N (v1)
- [x] Rate limiting needed: Y
- [x] OWASP relevance: IDOR, XSS
- [x] Concurrent access risk: N

## Architecture class
- Class: fan-out
- Peak load (this feature): ≤2000 LinkedContacts school-wide; ~10 announce events/min spike
- Write path (planned): KV/D1 announcement put; audience resolve at read (school/class/division/student)
- Read path (planned): REST admin list + parent feed/inbox poll
- ADR required: N — query-time fan-out; ADR-001

## Non-functional
- p95 latency target: < 400 ms create/list
- Sustained write rate: < 10 announce events/min
- Fan-out ceiling: ≤2000 LinkedContacts per school-wide announce
- Degradation: skip frozen; Admin sees skipped/undeliverable count
- Load test stub: none at school scale

## Feature flag
- Required: N

## Out of Scope (this feature)
- ClassTeacher announce (F8)
- SMS gateway
- Dynamic operational segments (F25 — overdue fees, etc.)

## Related
- **F25** — smart segments (fee overdue reminders) extends F10 create path; ships M3 with F14

## Risk
- Level: low
