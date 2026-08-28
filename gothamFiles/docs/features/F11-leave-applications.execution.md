# F11 — Leave applications — Execution packet

> Compact anchor for LEAN loops. PRD: `F11-leave-applications.md`.

## Mission

LinkedContact submits multi-day leave for active linked student; ClassTeacher approves/rejects; Admin may override; approved ranges sync attendance to Leave with audited corrections when Present was already marked.

## Done when

- [AC 1] Active LinkedContact submits consecutive date range + reason for linked non-frozen student (incl. future dates).
- [AC 2] ClassTeacher of student's class approves or rejects pending applications.
- [AC 3] Admin override approve/reject; action audited.
- [AC 4] On approve, attendance dates reflect Leave (correct Present → Leave).
- [AC 5] Frozen student/contact cannot submit — 403.
- [AC 6] Overlapping open application for same student rejected.
- [AC 7] Approve after Present → correction audited + renotify signal.
- [AC 8] Reject leaves attendance unchanged.
- [AC 9] Pending applications are not attendance status until approved (F19 calendar reads marks only).

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f11.yaml` |
| Backend | `apps/api/src/modules/leave/` (apply/list/decide + attendance sync) |
| Admin web | `/admin/leave` — pending queue + override |
| Mobile parent | `/parent/leave` — apply + list own applications |
| Mobile teacher | teacher leave queue — approve/reject |
| i18n | `packages/i18n` — `leave.*`, `admin.leave.*`, `teacher.leave.*`, `parent.leave.*` |
| Tests | `apps/api/src/modules/leave/f11-leave.test.ts` |

## Security touch

LinkedContact scope via StudentLink; ClassTeacher division scope; Admin override audited; reason text plain; IDOR on student_id; overlap transaction via single open rule.

## STOP WHEN

All AC tests green, surfaces wired, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Staff leave
- Medical certificate upload
- Partial-day / partial-range approve (v1 all-or-nothing)
