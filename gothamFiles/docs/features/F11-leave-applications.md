# F11 — Leave applications

## User Story
As a LinkedContact, I want to apply for leave for my child, and as ClassTeacher/Admin I want to approve or override so that attendance stays consistent.

## Acceptance Criteria
1. Active LinkedContact can submit a leave application for a linked non-frozen student with **consecutive multi-day date range** (including **future planned** dates) and reason.
2. ClassTeacher of the student’s class can approve or reject.
3. Admin can override approve/reject; action audited.
4. On approve, attendance for those dates reflects Leave (or triggers correction if already Present).
5. Frozen student/contact cannot submit; API returns 403.
6. [edge case] Two LinkedContacts submit overlapping ranges for same student → second rejected or merged per single open application rule (one open app per student+overlapping range).
7. [edge case] Approve after Present marked → attendance correction audited and LinkedContacts re-notified if status changes.
8. [edge case] Reject leaves attendance unchanged.
9. Parent may start leave from the **F19 glass attendance calendar** (range select); pending applications are **not** an attendance day status until approved.

## Screens
- parent/leave → `/parent/leave` · AC: 1, 5–6, 9
- parent/attendance calendar → F19 · AC: 9
- teacher/leave → `/teacher/leave` · AC: 2, 4, 7–8
- admin/leave → `/admin/leave` · AC: 3

## Edge Cases & Error States
- 6–8. [edge case] Overlap, correction, reject
- [note] Multi-day partial approve — out of scope v1 (all-or-nothing)

## Security
- [x] Auth required: Y — LinkedContact / ClassTeacher / Admin
- [x] Auth scope: StudentLink / class / admin
- [x] Input fields at risk: reason text, dates
- [x] Sensitive data in response: Y — leave reasons
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: Y — overlapping applications; unique constraint/transaction

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- Staff leave
- Medical certificate upload (unless added later)

## Risk
- Level: medium
