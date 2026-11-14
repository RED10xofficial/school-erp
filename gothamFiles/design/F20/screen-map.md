# F20 — Screen map (sub-step 0)

> School-year **defined exams** + teacher publish against an exam (or ad-hoc) + parent per-exam detail and ≤3-exam compare. Builds on F9 marks (TeachingAssignment entries) and F21 Marks announcements for ad-hoc publish.

## UX brief

| Lens | Decision |
|------|----------|
| **Purpose** | Admin names/orders exams once per year; teachers publish marks **in exam context**; parents read and compare results without hunting subjects. |
| **Audience** | Admin (web CRUD); Teacher (mobile publish); LinkedContact (mobile read/compare). |
| **Success** | Admin catalog ≤2 min setup; teacher picks exam or ad-hoc then same F9 roster flow; parent opens one exam → all subjects; compare picks up to 3 exams with clear “not published” gaps. |
| **Visual tone** | Admin: existing admin table/form patterns. Mobile: F9/F18 liquid-glass lists + bottom sheet / modal for exam detail and compare grid. |
| **Anchors** | F9 `ParentMarksScreen` + detail sheet; admin services/calendar list patterns; spike **compound parent read** (catalog + compare in one fetch). |
| **Fidelity** | Sub-step 0 locks routes, API shapes, and exam_id on publish — not pixel polish. |

**Defined exam:** `{ id, name, sort_order, school_year }` — server-ordered list for pickers and parent UI.

**Ad-hoc publish:** `exam_id` null on publish batch → auto-create **Marks**-typed announce (F21 AC linkage); still uses F9 entry storage keyed by assignment + student (+ exam dimension in store — see execution packet).

---

## Web — Admin (`apps/admin`)

| PRD screen | Route / area | Layout | Components (planned) | AC |
|------------|--------------|--------|----------------------|-----|
| admin/exam-catalog | Settings or Academics → **Exam catalog** | Ordered list + add/edit | Table/list, inline reorder (up/down or drag), name field, save/delete confirm | 1 |

**States:** empty catalog (copy: teachers can still ad-hoc); validation on duplicate names; optimistic reorder with server `sort_order`.

---

## Mobile — Teacher (`apps/mobile`)

| PRD screen | Nav | Layout | Components | AC |
|------------|-----|--------|------------|-----|
| teacher-marks-publish (extend) | Teacher → **Marks** tab / assignment flow | Exam picker step before roster entry | Reuse assignment list + entry grid; add **Defined exam** chips + **Ad-hoc** option | 2 |
| (same) publish confirm | Stack | Publish CTA | Existing publish; body includes optional `defined_exam_id` | 2, 5 |

**Flow:**

```
TeacherMarksAssignments → pick assignment → [NEW] pick exam (catalog | Ad-hoc) → entry grid → publish
```

If catalog empty → only Ad-hoc enabled (edge case).

---

## Mobile — LinkedContact (`apps/mobile`)

| PRD screen | Nav | Layout | Components | AC |
|------------|-----|--------|------------|-----|
| parent-marks-modal (extend) | Tab **Marks** | Exam list or segmented control by defined exam | Extend `ParentMarksScreen`: exam selector row, subject breakdown modal per exam | 3 |
| parent-marks-compare | From marks tab | ≤3 exam multi-select + subject rows | Compare table: subject × exam columns; cell = score or “Not published” | 4 |

**Navigation:**

```
ParentShell → Marks tab
├── Exam detail modal (subjects for one defined_exam_id)
└── Compare mode → select 2–3 exams → grid
```

**Compound read (spike v1):** `GET /v1/linked-contact/marks/exams` returns `{ catalog: DefinedExam[], by_exam: {...}, compare?: ... }` with optional `exam_ids` query (max 3) to avoid parent waterfall.

---

## API (planned — sub-step 1 `f20.yaml`)

| Path | Role | AC |
|------|------|-----|
| `GET/POST /v1/admin/defined-exams` | List/create | 1 |
| `PATCH /v1/admin/defined-exams/{id}` | Rename / reorder | 1 |
| `DELETE /v1/admin/defined-exams/{id}` | Remove if unused (or soft-disable) | 1 |
| `POST /v1/teacher/marks/assignments/{id}/publish` | Extend body: `defined_exam_id?: string \| null` | 2, 5 |
| `GET /v1/linked-contact/marks/exams` | Catalog + per-exam subject marks; `exam_ids` for compare (≤3) | 3, 4 |

Extend F9 entry model: marks entries scoped by `(assignment_id, student_id, defined_exam_id | null)` for structured exams; ad-hoc uses `null` and triggers announce writer on publish.

---

## i18n (planned)

| Namespace | AC |
|-----------|-----|
| `admin.exams.*` | 1 |
| `teacher.marks.exam_*` | 2 |
| `parent.marks.exam_*`, `parent.marks.compare_*` | 3–4 |

---

## Out of scope (this map)

- Rank/grade computation, report PDF (PRD)
- Parent editing marks
- Cross-child compare
