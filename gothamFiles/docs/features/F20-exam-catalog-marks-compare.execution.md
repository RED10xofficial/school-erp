# F20 — Exam catalog & marks compare — Execution packet

> PRD: `F20-exam-catalog-marks-compare.md` · Spike: `gothamFiles/docs/spikes/F20-spike.md`

## Mission
Name school-year exams in admin, publish teacher marks against a defined exam or ad-hoc, and let parents view and compare published results by exam.

## Done when
> Fox syncs bullets to `gothamFiles/.gate/F20-tasks.json` — all `passes: true` before demo.

- [AC 1] Admin creates, renames, reorders, and deletes defined exams for the school year.
- [AC 2] Teacher publishes marks for a defined exam or ad-hoc (`defined_exam_id` null) on an assignment.
- [AC 3] LinkedContact opens one defined exam and sees subject-level published marks (or not published).
- [AC 4] LinkedContact selects up to 3 exams and compares marks per subject side-by-side.
- [AC 5] Ad-hoc publish auto-posts a Marks-typed announcement (F21 inbox).

## Deliverables
| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f20.yaml` (+ extends `f9.yaml` publish/entry schemas) |
| Backend | `apps/api/src/modules/marks/` (store + routes), new `defined-exam` store or marks submodule; admin routes under `apps/api/src/modules/admin/` or marks |
| Admin web | `apps/admin` exam catalog page |
| Mobile | Extend `TeacherMarks*` flow + `ParentMarksScreen` / compare UI |
| Tests | API AC tests `f20-marks-exams.test.ts` (name TBD); reuse F9 patterns |
| Announce | Hook ad-hoc publish to existing announce writer (F8/F10/F21 marks type) |

## Data model (ponytail v1)
- KV records: `defined-exam:{id}` + index list `defined-exams:ordered`
- Marks entry key extends F9: include `defined_exam_id` segment (nullable = ad-hoc bucket per assignment publish)

## Security touch
Same as F9 for teacher/parent; admin session + RBAC for catalog mutations.

## STOP WHEN
All AC API tests green + admin catalog smoke + mobile exam detail + compare demo.

## DO NOT
- Rebuild F9 from scratch — extend publish/list/detail
- Rank/grade formulas or PDF export
- Scope beyond PRD
