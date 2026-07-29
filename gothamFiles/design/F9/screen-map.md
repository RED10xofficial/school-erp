# F9 — Screen map (sub-step 0)

> PRD screens → React Native mobile (SubjectTeacher + ClassTeacher read + LinkedContact). Admin marks ledger out of scope for v1 UI (staff drafts via API scope only). No HTML mockups.

## UX brief (Impeccable shape — inferred, Bruce *proceed*)

| Lens | Decision |
|------|----------|
| **Purpose** | Subject teachers draft marks per TeachingAssignment; publish when ready; guardians see **published** results only on the active child. |
| **Audience** | SubjectTeacher (mobile, between classes); ClassTeacher (read-only class overview); LinkedContact (mobile, calm progress read). |
| **Success** | Draft saved per student × assignment; publish flips visibility + audit; parent chart/rows update; wrong scope or frozen fails closed. |
| **Visual tone** | Report card — `warning-muted` for draft, `success-muted` for published; tabular numbers (`tabular-nums`); no gamified leaderboard. |
| **Anchors** | School report card (subject rows), Google Classroom gradebook (draft → return), bank statement (published-only read). |
| **Fidelity** | Production RN at build; sub-step 0 locks routes + IA only. |

---

## Requirements reflect-back (5 bullets)

1. **Who:** SubjectTeacher with **TeachingAssignment** creates/updates **draft** marks; **Publish** on that assignment; **LinkedContacts** read **published** only for linked students; **ClassTeacher** reads draft/overview across subjects for main class but cannot publish another teacher’s subject without assignment.
2. **Done when:** Draft write + publish audited; API hides drafts from LinkedContact (404/403); partial subject publish visible in UI labels; freeze blocks new visibility for guardians.
3. **Scope:** Scoped to `teaching_assignments` (class × division × subject); numeric score + feedback text v1; optional R2 report file deferred unless OpenAPI adds upload AC.
4. **Out of scope:** AI interpretation (F16), public marksheets, admin bulk CSV UI, period-level marks.
5. **Security:** IDOR on student/assignment; auth + mode guards; publish transition guard for concurrent publish; minor’s marks in responses.

---

## Mobile — SubjectTeacher (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| teacher/marks | `TeacherMarksAssignments` | **More** tab → stack push | List of caller’s assignments (class · division · subject) | `GlassPressable` rows, `Badge` draft/published mix, `EmptyState`, `LoadingState`, `ErrorState` | `spacing.touch`, keys `teacher.marks.*` | 1, 6, 8 |
| teacher/marks roster | `TeacherMarksRoster` | Stack push | Student rows: name, score field, feedback, row status | `GlassPanel`, inline numeric input, `Badge` draft/published, sticky **Publish** CTA | `warning-muted` draft banner | 1, 3, 6 |
| teacher/marks (ClassTeacher overview) | `TeacherMarksClassOverview` | Same entry when user is ClassTeacher without assignment on subject | Read-only grid: students × subjects, draft/published labels | `Banner` when view-only; no publish on others’ subjects | keys `teacher.marks.overview*` | 4 |

**Navigation flow (ponytail: More hub until DESIGN_SYSTEM §1 dedicated Marks tab):**

```
TeacherTabs
├── Attendance
├── Chat → ChatThread
└── More → TeacherMoreScreen
         └── TeacherMarksAssignments
             └── TeacherMarksRoster
```

**TeacherMarksRoster layout:**

```
┌─────────────────────────────────┐
│ ←  5A · Mathematics              │  ← assignment chip (read-only)
│ [ Draft — not visible to parents ]│  ← warning-muted Banner when any draft
├─────────────────────────────────┤
│ Student A    [ 85 ]  [ feedback ]│  ← row: published Badge if published
│ Student B    [ __ ]  [          ]│
├─────────────────────────────────┤
│ [ Publish marks ]                │  ← confirms; disabled if no drafts / 403
└─────────────────────────────────┘
```

**States:**

| State | UI | AC |
|-------|-----|-----|
| No assignment | `EmptyState` + link to office | 8 |
| Save draft | Optimistic row + toast | 1 |
| Publish success | Toast + rows flip to published Badge | 3, 5 |
| Partial class (multi-subject child) | Roster shows this subject only; parent sees per-subject labels | 6 |
| Not assigned | 403 → `ErrorState` | 8 |

---

## Mobile — LinkedContact (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| parent/marks | `ParentMarksScreen` | Stack from Home achievement card / quick link | Subject list: name, latest published score, “Not published yet” for pending | `GlassPanel` rows, `EmptyState`, `LoadingState`, `ErrorState`, pull-to-refresh | keys `parent.marks.*` | 2, 3, 6, 7 |
| parent/marks detail | `ParentMarksDetail` | Stack push (optional v1: expand row) | Score, feedback, `published_at`, subject label | `Banner` frozen | shared `marks.*` | 3, 7 |

**Flow:** `ParentHome` achievement card + quick row → `ParentMarksScreen` for **active child**. Draft subjects omitted or labeled unpublished (API 404/empty). Frozen child: switcher omits (F5); API deny → `Banner` + `EmptyState`.

**Home integration:** Replace placeholder achievement/trend on `ParentHomeScreen` with dashboard section fed by published aggregates (same API family as marks list).

---

## API (`apps/api` — sub-step 1 OpenAPI)

| Need | Path | Notes | AC |
|------|------|-------|-----|
| List assignments (teacher) | `GET /v1/teacher/marks/assignments` | Caller’s TeachingAssignments + per-assignment draft/published counts | 1, 6 |
| Roster + drafts (teacher) | `GET /v1/teacher/marks/assignments/{assignmentId}/entries` | Staff see drafts | 1, 4 |
| Upsert draft | `PUT /v1/teacher/marks/assignments/{assignmentId}/entries/{studentId}` | Body `{ score?, feedback? }`; status stays draft until publish | 1, 8 |
| Publish assignment | `POST /v1/teacher/marks/assignments/{assignmentId}/publish` | Atomic transition draft→published; audit + notify LinkedContacts | 3, 5, 6 |
| ClassTeacher overview | `GET /v1/teacher/marks/class-overview` | Main class; read drafts across subjects; no publish without assignment | 4 |
| Parent published list | `GET /v1/linked-contact/marks` | Active child; **published only** | 2, 3, 6, 7 |
| Parent detail | `GET /v1/linked-contact/marks/{subjectId}` or query | Published row + feedback | 3 |
| Dashboard hook | extend `GET /v1/linked-contact/dashboard` | `marks_summary` + trend for Home card | 2, 3 |

**Data:** `marks_reports` (+ optional `marks_report_files` later) per DATABASE.md; status enum `draft` \| `published`; publish sets `published_at`; freeze guard on LinkedContact reads/notifications.

---

## Shared i18n (`packages/i18n`)

| Key | EN (stub) |
|-----|-----------|
| `teacher.marks.title` | Marks |
| `teacher.marks.draftBanner` | Draft — not visible to parents |
| `teacher.marks.publish` | Publish marks |
| `teacher.marks.published` | Published |
| `teacher.marks.notAssigned` | You’re not assigned to enter marks for this class |
| `teacher.marks.overviewTitle` | Class marks overview |
| `parent.marks.title` | Marks & reports |
| `parent.marks.empty` | No published marks yet |
| `parent.marks.notPublished` | Not published yet |
| `parent.marks.frozen` | Marks unavailable — contact the school |

---

## AC coverage check

| AC | Screen / surface |
|----|------------------|
| 1 | TeacherMarksRoster + PUT draft |
| 2 | Parent API/list hides drafts |
| 3 | Publish + parent read |
| 4 | Class overview GET; no cross-subject publish |
| 5 | Audit + notification on visibility change |
| 6 | Per-subject published vs not labels |
| 7 | Freeze on LinkedContact read |
| 8 | 403 without TeachingAssignment |

## Out of scope (F9 UI)

- Admin web marks editor
- Report PDF upload UI (unless added in OpenAPI pass)
- Teacher web (`CONSTRAINTS` — teacher mobile)
