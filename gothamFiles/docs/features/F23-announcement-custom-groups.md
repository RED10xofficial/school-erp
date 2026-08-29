# F23 — Announcement custom groups

## Status
**Planned** — deferred after F10 teacher audience (2026-08-26).

## User Story
As an Admin, I want to create reusable groups (e.g. youth festival participants) mixing students and teachers so I can announce to that group without rebuilding the list each time.

## Acceptance Criteria
1. Admin can announce to a stored named group (F10 audience extended with `custom_group` + `group_id`).
2. Delivery reuses F10: student members fan out to non-frozen LinkedContacts; teacher members to active teachers; Admin sees skipped/undeliverable count.
3. Non-Admin receives 403 on group announce or group write.
4. [edge case] Empty group or unknown `group_id` returns 422.
5. [edge case] Mixed student + teacher members on one send returns 422 (dual fan-out out of scope).

## Out of scope for v1 slice
- Mixed student + teacher delivery in one send (requires dual fan-out)
- Group CRUD UI and membership management

## Depends
- F10 (admin announcements)
- F4 (roster)

## Notes
- v1 alternative: use F10 **student** audience with class/division filters, or **all_teachers** / **teacher** for staff-only messages until groups ship.
- **Operational sets** (overdue fees, etc.) → **F25 smart segments**, not F23.

## Edge Cases & Error States
- [edge case] Empty group (no members) — publish returns 422; compose shows empty preview.
- [edge case] Frozen LinkedContact or inactive teacher in membership — skip at send; Admin sees skipped/undeliverable count (F10 parity).
- [edge case] Member left roster after add — resolve membership at send, not at group-create.
- [edge case] Mixed student + teacher in one send — 422 in v1 (dual fan-out out of scope).

## Architecture class
- Class: fan-out (extends F10)
- Peak load (this feature): group size ≤ school roster (~2000); same ~10 announce events/min spike as F10
- Write path (planned): stored group membership ids → F10 announce put; **student-only or teacher-only per send** (no dual fan-out in v1)
- Read path (planned): reuse F10 parent feed / teacher inbox poll
- ADR required: N — query-time fan-out; ADR-001

## Non-functional
- p95 latency target: < 400 ms create/list (same as F10)
- Sustained write rate: < 10 announce events/min
- Fan-out ceiling: ≤2000 recipients per send; group membership bounded by school roster
- Degradation: skip frozen/inactive; Admin sees skipped count
- Load test stub: none at school scale
