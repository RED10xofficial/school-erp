# Proposal — F6

> Fox-generated change folder. Alfred maintains; Bruce approves demo only.

## Why
See PRD excerpt below.

```
# F6 — Daily attendance

## User Story
As a ClassTeacher, I want to mark and correct daily attendance for my main class so that LinkedContacts see accurate presence and the school has an audit trail.

## Acceptance Criteria
1. Only the ClassTeacher of a class/division can submit that class’s daily attendance for a date.
2. Attendance marks each enrolled student Present/Absent/Leave (or equivalent enum) for the day.
3. ClassTeacher can correct a submitted day’s marks; each change writes an audit entry.
4. Admin can override attendance; override is audited with Admin identity.
5. On status change that LinkedContacts should see, system enqueues re-notification to active (non-frozen) LinkedContacts.
6. While student is frozen, staff can still mark attendance; LinkedContact attendance summary APIs return 403 or omit that child.
```
