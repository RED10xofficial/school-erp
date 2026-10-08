# F19 — Screen map (sub-step 0)

> Parent month attendance calendar — glass month grid, status borders, leave entry on future dates. Replaces list-first `ParentAttendanceScreen` layout.

## UX brief (Impeccable shape — inferred)

| Lens | Decision |
|------|----------|
| **Purpose** | LinkedContact sees attendance patterns for the active child at a glance; one tap to apply leave on a future date. |
| **Audience** | LinkedContact (mobile, quick glance between errands). |
| **Success** | Whole month readable in one screen; color border = status without reading labels; prev/next month feels instant. |
| **Visual tone** | Same light liquid-glass as F18 — `GlassPanel` month chrome, bordered day cells on cream ambient; not a dense admin register. |
| **Anchors** | iOS Calendar month grid (navigation), Google Calendar day color dots (status at edge), F18 parent home cards (glass surfaces). |
| **Fidelity** | Production RN at build; sub-step 0 locks route + IA + API month contract only. |

**Status → border color (past/today):** `present` green · `absent` red · `leave` amber · `unmarked` gray.

**Future dates:** bare cell (no status border); tappable → F11 leave apply with `start_date` / `end_date` prefilled to tapped day.

**Pending leave (F11 AC9):** not shown as `leave` on calendar until approved.

---

## Mobile — LinkedContact (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| parent/attendance calendar | `ParentAttendance` | Tab **Attendance** (parent set) or stack push from F18 home attendance card | Month header + 7-column grid | `MonthCalendarHeader` (prev/next + label), `AttendanceMonthGrid`, `AttendanceDayCell`, `GlassPanel`, `GlassPressable`, `SkeletonBlock`, `Banner` (frozen), `EmptyState` | `colors.success/error/warning/textMuted` borders; `parent.attendance.calendar.*` keys | 1–4 |
| parent/attendance calendar → leave | `ParentLeaveApply` | Stack overlay from calendar future-day tap | Pre-filled date range | Reuse `ParentLeaveApplyScreen` + optional `initialStartDate` / `initialEndDate` props | `parent.leave.*` | 3 |

**Navigation flow:**

```
ParentShell (LinkedContact)
├── Tab: Attendance → ParentAttendance (month calendar — F19)
│   └── future day tap → leave-apply stack (F11)
└── ParentHome (F18) attendance section → same ParentAttendance route
```

**ParentAttendance layout (target):**

```
┌─────────────────────────────────┐
│ ‹ Attendance · Ananya · 5A      │
├─────────────────────────────────┤
│  ◀   September 2026   ▶         │
├─────────────────────────────────┤
│ Su Mo Tu We Th Fr Sa            │
│        1  2  3  4  5  6         │  ← each cell: date num + colored border
│  7  8  9 10 11 12 13            │     past: present/absent/leave/unmarked
│ 14 15 16 17 18 19 20            │     future: bare, pressable
│ …                               │
└─────────────────────────────────┘
```

**States:**

| State | UI | AC |
|-------|-----|-----|
| Loading month | Skeleton grid in `GlassPanel` | 1 |
| Empty month (no marks) | All past cells `unmarked` gray border | edge |
| Weekend / holiday | Neutral border (no present expectation) | edge |
| Frozen child | `Banner` — same as current list screen | Security |
| Month navigation | Fetch/cache per `YYYY-MM`; animate header label only | 4 |
| Today | Subtle ring or bold date num (not a fifth status color) | 1 |

---

## API

| Path | Notes | AC |
|------|-------|-----|
| `GET /v1/linked-contact/attendance?month=YYYY-MM` | **Extend F6** — return all days in month for active child (status per day); pending leave excluded from `leave` status | 1–2 |
| Existing `GET /v1/linked-contact/attendance` (limit) | Keep for F18 dashboard snippet; calendar uses month query | — |

OpenAPI delta in sub-step 1: `f19.yaml` references + extends `f6.yaml` attendance schemas.

---

## i18n

| Surface | AC |
|---------|-----|
| `parent.attendance.calendar.*` — month label, weekday headers, legend, empty | 1–4 |
| Reuse `teacher.attendance.status.*` for legend labels | 2 |

---

## Out of scope (this map)

- Teacher attendance calendar
- Yearly summary / heatmap
- In-calendar pending-leave badge (list tab covers pending)
