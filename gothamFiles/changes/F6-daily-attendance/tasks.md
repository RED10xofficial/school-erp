# Tasks — F6

- [ ] T1: [AC 1] Only the ClassTeacher of a class/division can submit that class’s daily attendance for a date.
- [ ] T2: [AC 2] Attendance marks each enrolled student Present/Absent/Leave for the day.
- [ ] T3: [AC 3] ClassTeacher can correct a submitted day’s marks; each change writes an audit entry.
- [ ] T4: [AC 4] Admin can override attendance; override is audited with Admin identity.
- [ ] T5: [AC 5] On status change LinkedContacts should see, system enqueues re-notification to active (non-frozen) LinkedContacts.
- [ ] T6: [AC 6] While student is frozen, staff can still mark attendance; LinkedContact attendance summary APIs return 403 or omit that child.
- [ ] T7: [AC 7] No ClassTeacher assigned → submit rejected unless Admin assigns ClassTeacher.
- [ ] T8: [AC 8] Mid-year admit: prior days unmarked/N/A, not false Present.
- [ ] T9: [AC 9] Correction after notify audits and re-notifies on status change.

Synced from `gothamFiles/.gate/F6-tasks.json`.
