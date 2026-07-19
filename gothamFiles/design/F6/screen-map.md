# F6 — Screen map (sub-step 0)

> PRD screens → React Navigation + Admin web + API. Teacher + LinkedContact mobile; Admin override web. No HTML mockups.

## UX brief (Impeccable shape — inferred, Bruce *proceed*)

| Lens | Decision |
|------|----------|
| **Purpose** | ClassTeacher marks one class/day fast at bell time; LinkedContact sees summary only; Admin fixes disputes with audit. |
| **Audience** | ClassTeacher (mobile, rushed, standing); LinkedContact (mobile, anxious glance); Admin (web, desk). |
| **Success** | Whole class marked in one submit; corrections audited; parent sees today + recent without stale push confusion. |
| **Visual tone** | Restrained — same tokens as F5; attendance is utility not hero. Scene: teacher in corridor light, thumb taps, high contrast status chips. |
| **Anchors** | WhatsApp read receipts (status clarity), Google Calendar day view (date scoping), school register (row list + ternary mark). |
| **Fidelity** | Production-ready components at build; sub-step 0 locks routes + IA only. |

**Status enum (UI):** `present` · `absent` · `leave` · `unmarked` (pre-admission / no record — AC 8).

---

## Mobile — Teacher mode (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| teacher/attendance | `TeacherAttendance` | Bottom tab **Attendance** (teacher set) | Date strip + scroll student list | `DatePickerRow`, `AttendanceStudentRow` (name + 3-way `SegmentedControl`), `SubmitBar`, `LoadingState`, `ErrorState`, `Banner` (no ClassTeacher) | `colors.primary`, `spacing.touch`, keys `teacher.attendance.*` | 1–3, 7–9 |

**Navigation flow (Teacher mode):**

```
App (session + mode = Teacher)
└── TeacherStack
    └── TeacherTabs
        ├── TeacherAttendance   ← default landing tab (F6)
        ├── PlaceholderChat     (ponytail: F8/F7 stub)
        └── PlaceholderMore     (mode switch)
```

**TeacherAttendance layout:**

```
┌─────────────────────────────────┐
│ ClassSync · 5A · Wed 18 Jul  ▾  │  ← class from ClassTeacher assignment; date picker
├─────────────────────────────────┤
│ Ananya Nair      [P][A][L]      │  ← one row per enrolled student
│ …                               │
├─────────────────────────────────┤
│ [ Submit attendance ]           │  ← disabled until all rows set; block double-submit
└─────────────────────────────────┘
```

**States:**

| State | UI | AC |
|-------|-----|-----|
| First submit | All rows must be P/A/L before submit enabled | 2 |
| Day already submitted | Rows editable; submit → **Save corrections**; toast on audit write | 3, 9 |
| Not ClassTeacher for class/date | `Banner` blocked — contact Admin | 1, 7 |
| No ClassTeacher on class | Same banner + link hint to Admin assignments | 7 |
| Mid-year admit | Rows before admission date show **Unmarked** (read-only) | 8 |
| Concurrent edit | Last write wins; refresh on focus | Security |

---

## Mobile — LinkedContact mode (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| parent/attendance | `ParentAttendance` | Stack push from Home attendance card / tab stub | Header child chip + summary list | `ChildSwitcherChip`, `AttendanceSummaryList`, `AttendanceDayRow`, `EmptyState`, `Banner` (frozen) | `surfaceElevated`, keys `parent.attendance.*` | 5–6 |

**Flow:**

- `ParentHome` attendance section (F5 placeholder) → tap → `ParentAttendance` for **active child**.
- Pull-to-refresh on open (AC edge: stale push on device).
- Frozen child: omit from switcher (F5); if API 403 → `EmptyState` + Admin-contact copy.

**ParentAttendance layout:**

```
┌─────────────────────────────────┐
│ ←  Attendance · Ananya · 5A      │
├─────────────────────────────────┤
│ Today        Present              │
│ Tue 17 Jul   Present              │
│ Mon 16 Jul   Absent               │
│ …                                 │
└─────────────────────────────────┘
```

---

## Admin web (`apps/admin`)

| Screen | Route | Components | AC |
|--------|-------|------------|-----|
| Attendance override | `/admin/attendance` | AppShell, `FieldSelect` (class/division + date), DataTable (student × status), `SegmentedControl` or Select per row, Button primary **Override**, `Dialog` confirm destructive, audit sidebar/toast, ErrorState | 4, 9 |
| ClassTeacher assign (existing) | `/admin/assignments` | Existing Form modal — **no new route**; AC 7 rejection copy links Admin here | 7 |

**Admin override flow:** read day → change status → confirm dialog (shows prior + new + actor) → audit entry + re-notify queue (AC 5, 9).

---

## API (`apps/api` — sub-step 2 OpenAPI)

| Need | Path | Notes | AC |
|------|------|-------|-----|
| Teacher day sheet | `GET /v1/teacher/attendance` | Query `date`, scoped to caller’s ClassTeacher class | 1, 2, 8 |
| Submit day | `PUT /v1/teacher/attendance` | Body `{ date, marks[] }`; 403 if not ClassTeacher | 1, 2 |
| Correct mark | `PATCH /v1/teacher/attendance/{studentId}` | Body `{ date, status }`; writes audit | 3, 9 |
| Parent summary | `GET /v1/linked-contact/attendance` | Active child from session; 403 or omit if frozen | 5, 6 |
| Dashboard attendance snippet | `GET /v1/linked-contact/dashboard` | Extend `attendance` section with today status (F5 wire) | 5 |
| Admin override | `POST /v1/admin/attendance/override` | Body `{ student_id, date, status, reason? }`; audit admin id | 4, 9 |
| Re-notify queue | internal | On status change visible to LinkedContacts | 5, 9 |

**Pagination:** parent summary default 30 days cursor; teacher list = full class (typical ≤60).

---

## Shared i18n (`packages/i18n`)

| Key | EN (stub) | ML (stub) |
|-----|-----------|-----------|
| `teacher.attendance.title` | Attendance | ഹാജർ |
| `teacher.attendance.submit` | Submit attendance | ഹാജർ സമർപ്പിക്കുക |
| `teacher.attendance.saveCorrections` | Save corrections | തിരുത്തലുകൾ സംരക്ഷിക്കുക |
| `teacher.attendance.noClassTeacher` | No class teacher assigned — ask the office | ക്ലാസ് ടീച്ചർ നിയമിച്ചിട്ടില്ല |
| `teacher.attendance.status.present` | Present | ഹാജർ |
| `teacher.attendance.status.absent` | Absent | അനുപস্থിതി |
| `teacher.attendance.status.leave` | Leave | അവധി |
| `teacher.attendance.status.unmarked` | Unmarked | രേഖപ്പെടുത്തിയിട്ടില്ല |
| `parent.attendance.title` | Attendance | ഹാജർ |
| `parent.attendance.today` | Today | ഇന്ന് |
| `parent.attendance.frozen` | Attendance unavailable — contact the school | ഹാജർ ലഭ്യമല്ല |
| `admin.attendance.title` | Attendance override | ഹാജർ ഓവർറൈഡ് |
| `admin.attendance.confirmOverride` | Override attendance for this student? | ഈ കുട്ടിയുടെ ഹാജർ മാറ്റണോ? |

---

## AC coverage check

| AC | Screen / surface |
|----|------------------|
| 1 | TeacherAttendance submit auth |
| 2 | TeacherAttendance row marks |
| 3 | TeacherAttendance correction + audit |
| 4 | `/admin/attendance` override |
| 5 | Re-notify job (backend); parent sees updated summary on refresh |
| 6 | Parent API 403/omit; staff mark unchanged |
| 7 | Teacher banner + Admin `/admin/assignments` |
| 8 | Teacher `unmarked` rows; parent N/A days |
| 9 | Correction + override both audit + re-notify |

## Out of scope (F6)

- Period/subject attendance
- Leave application workflow (F11) beyond `leave` enum
- Push notification delivery UI (queue only)
- Attendance analytics / reports export
