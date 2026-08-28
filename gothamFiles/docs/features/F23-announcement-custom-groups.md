# F23 — Announcement custom groups

## Status
**Planned** — deferred after F10 teacher audience (2026-08-26).

## User Story
As an Admin, I want to create reusable groups (e.g. youth festival participants) mixing students and teachers so I can announce to that group without rebuilding the list each time.

## Out of scope for v1 slice
- Mixed student + teacher delivery in one send (requires dual fan-out)
- Group CRUD UI and membership management

## Depends
- F10 (admin announcements)
- F4 (roster)

## Notes
- v1 alternative: use F10 **student** audience with class/division filters, or **all_teachers** / **teacher** for staff-only messages until groups ship.
- **Operational sets** (overdue fees, etc.) → **F25 smart segments**, not F23.
