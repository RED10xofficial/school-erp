# F6 — Daily attendance — Execution packet

> Compact anchor for LEAN loops. PRD: `F6-daily-attendance.md`. Screen map: `gothamFiles/design/F6/screen-map.md`.

## Mission

ClassTeacher marks daily attendance for their main class on mobile; LinkedContact sees summary for the active child; Admin can override on web — all with audit trail and re-notify on parent-visible changes.

## Done when

- [AC 1] Only the ClassTeacher of a class/division can submit that class’s daily attendance for a date.
- [AC 2] Attendance marks each enrolled student Present/Absent/Leave for the day.
- [AC 3] ClassTeacher can correct a submitted day’s marks; each change writes an audit entry.
- [AC 4] Admin can override attendance; override is audited with Admin identity.
- [AC 5] On status change LinkedContacts should see, system enqueues re-notification to active (non-frozen) LinkedContacts.
- [AC 6] While student is frozen, staff can still mark attendance; LinkedContact attendance summary APIs return 403 or omit that child.
- [AC 7] No ClassTeacher assigned for the day → submit rejected unless Admin assigns ClassTeacher (`/admin/assignments`).
- [AC 8] Student admitted mid-year: prior days without records show as unmarked/N/A, not false Present.
- [AC 9] Correction after notify still audits and re-notifies on status change.

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f6.yaml` |
| Backend | `apps/api/src/modules/attendance/` (teacher, parent read, admin override, audit, notify queue) |
| DB | Drizzle schema — `attendance_day`, `attendance_mark`, `attendance_audit` |
| Mobile teacher | `TeacherTabs`, `TeacherAttendanceScreen`, tab shell |
| Mobile parent | `ParentAttendanceScreen`; wire F5 dashboard attendance section |
| Admin web | `apps/admin/src/routes/AttendancePage.tsx` → `/admin/attendance` |
| i18n | `packages/i18n` — `teacher.attendance.*`, `parent.attendance.*`, `admin.attendance.*` |
| Tests | `apps/api/src/modules/attendance/f6-attendance.test.ts` |

## Security touch

Teacher mode + ClassTeacher scope on writes; Admin RBAC on override; LinkedContact read scoped to active StudentLink; IDOR on student/class/date; optimistic concurrency or last-write-wins with audit; frozen student omits parent reads; rate limit not required (NFR).

## STOP WHEN

All AC tests green, OpenAPI routes implemented, teacher + parent mobile + admin override wired, F5 dashboard attendance snippet live, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Period-level attendance
- Leave workflow beyond enum (F11)
- Push notification client UI
- Change F5 switcher semantics
- Netflix-style visual redesign
