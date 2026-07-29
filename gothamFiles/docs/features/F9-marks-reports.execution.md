# F9 — Marks & reports publish — Execution packet

> Compact anchor for LEAN loops. PRD: `F9-marks-reports.md`. Screen map: `gothamFiles/design/F9/screen-map.md`.

## Mission

Subject teachers draft and publish marks per TeachingAssignment; LinkedContacts see published results only; ClassTeacher reads class overview; publish/freeze/audit enforced server-side.

## Done when

- [AC 1] Teacher with TeachingAssignment can create/update **draft** marks/reports for students in that assignment.
- [AC 2] LinkedContacts cannot read draft marks (API returns 404/403).
- [AC 3] Teacher with assignment can **Publish** a draft set; afterward LinkedContacts (non-frozen) can read results.
- [AC 4] ClassTeacher may read draft/overview across subjects for main class but cannot publish another teacher’s subject without TeachingAssignment.
- [AC 5] Publish and unpublish/correction actions are audited; status change notifies LinkedContacts when visibility changes.
- [AC 6] Partial publish (one subject) is allowed; UI/API labels published vs not for other subjects.
- [AC 7] After freeze, LinkedContacts cannot see newly published results; staff retain access.
- [AC 8] Teacher without TeachingAssignment receives 403 on draft write/publish.

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f9.yaml` |
| Backend | `apps/api/src/modules/marks/` (assignments, entries, publish, class overview, linked-contact read, audit, notify) |
| DB | Drizzle — `marks_reports`, optional `marks_report_files` stub |
| Mobile teacher | `TeacherMoreScreen` → `TeacherMarksAssignments` + `TeacherMarksRoster` (+ overview when ClassTeacher) |
| Mobile parent | `ParentMarksScreen` + Home dashboard marks summary |
| i18n | `packages/i18n` — `teacher.marks.*`, `parent.marks.*` |
| Tests | `apps/api/src/modules/marks/f9-marks.test.ts` |

## Security touch

TeachingAssignment scope; IDOR on student/assignment; draft hidden from LinkedContact; freeze fail-closed; publish race guard; sensitive minor data in responses.

## STOP WHEN

All AC tests green, OpenAPI routes in source, teacher + parent surfaces wired, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- AI marks interpretation (F16)
- Public unauthenticated marksheets
- Admin roster-style marks UI in this feature
- Cross-subject publish without assignment
