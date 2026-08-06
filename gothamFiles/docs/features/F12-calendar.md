# F12 — School calendar & teacher notes

## User Story
As a LinkedContact, I want to see official school/class events, and as a Teacher I want private calendar notes so that parents never see my personal reminders.

## Acceptance Criteria
1. Admin (and authorized publishers) can create official school/class calendar events visible to relevant LinkedContacts.
2. LinkedContacts see official events for their active child’s class/school; they never see teacher private notes.
3. Teacher can create private notes visible only to that teacher.
4. UI/API for private notes is separate from “publish to class” so accidental publish requires an explicit publish action.
5. [edge case] Publishing a class event requires explicit publish flag; private note endpoints never accept audience=class.
6. [edge case] After student leaves a class, past class events remain readable as history or hidden per documented rule — v1: history remains for dates while enrolled.

## Screens
- parent/calendar → `/parent/calendar` · AC: 1–2
- teacher/calendar → `/teacher/calendar` · AC: 3–5
- admin/calendar → `/admin/calendar` · AC: 1

## Edge Cases & Error States
- 5–6. [edge case] Accidental publish prevention; left-class history
- [note] Recurring events — simple single dates v1 OK

## Security
- [x] Auth required: Y
- [x] Auth scope: admin/publisher write official; teacher owns private notes; LinkedContact read official
- [x] Input fields at risk: title, body
- [x] Sensitive data in response: Y — private notes must not leak
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: N

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- External Google Calendar sync
- Parent personal notes

## Risk
- Level: low
