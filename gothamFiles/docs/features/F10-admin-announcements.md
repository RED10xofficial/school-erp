# F10 — Admin announcements

## User Story
As an Admin, I want to announce to the whole school, a class, a division, or an individual student so that the right LinkedContacts are informed.

## Acceptance Criteria
1. Admin can create announcements with audience: school | class | division | student.
2. Non-frozen LinkedContacts of targeted students see the announcement.
3. Frozen contacts are skipped; Admin sees skipped/undeliverable count.
4. Non-Admin receives 403 on create.
5. Student-targeted announcement is visible to all active LinkedContacts of that student.
6. [edge case] Invalid audience reference (unknown class id) returns 422.
7. [edge case] v1 edit after send creates a correction/follow-up announcement linked to original (no silent rewrite of history).

## Screens
- admin/announcements → `/admin/announcements` · AC: 1–7
- parent/announcements → `/parent/announcements` · AC: 2–3, 5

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

## Feature flag
- Required: N

## Out of Scope (this feature)
- ClassTeacher announce (F8)
- SMS gateway

## Risk
- Level: low
