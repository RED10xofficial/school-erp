# F5 — Screen map (sub-step 0)

> PRD screens → React Navigation + API. Mobile-only (LinkedContact mode). No HTML mockups.

## Mobile (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| child-switcher | `ParentSwitch` | Root stack (LinkedContact gate) | Full-screen list + optional search | `ChildSwitcherList`, `ChildRow`, `SearchField` (when N > 12), `EmptyState` | `colors.surface`, `spacing.md`, keys `parent.switch.*` | 1–4, 6–7 |
| child-dashboard | `ParentHome` | Bottom tab **Home** (first tab) | Header child chip + scroll body | `ChildSwitcherChip`, `DashboardSection` ×4, `QuickLinkRow` | `surfaceElevated`, `radius.lg`, keys `parent.dashboard.*` | 5, 8 |

**Navigation flow (LinkedContact mode only):**

```
App (session + mode = LinkedContact)
└── ParentStack
    ├── ParentSwitch     ← shown when 0 active child OR user taps chip (multi-child)
    └── ParentTabs       ← default after child selected (or auto-skip when count = 1)
        ├── ParentHome   (Home tab)
        ├── PlaceholderChat   (ponytail: F7 — disabled stub)
        ├── PlaceholderFees   (ponytail: F14 — disabled stub)
        └── PlaceholderMore   (settings / mode switch)
```

**Auto-routing (AC 1):**

- After login + mode select: `GET /v1/linked-contact/children` (limit 2).
- If exactly one active link → `PUT /v1/me/active-child` then replace stack with `ParentTabs`.
- If zero active (all frozen) → `ParentSwitch` with Admin-contact empty state.
- If 2+ → `ParentSwitch` until selection.

**Header (persistent on tabs):**

```
┌─────────────────────────────────┐
│ ClassSync    [Ananya · 5A ▾]    │  ← ChildSwitcherChip opens sheet when multi-child
├─────────────────────────────────┤
│  Dashboard sections…            │
└─────────────────────────────────┘
```

**Dashboard shell sections (AC 5 — placeholders):**

| Section | Content | Wired later |
|---------|---------|-------------|
| Overall score | Card + “—” + subtitle | F9 |
| Attendance | Card + “Today: —” | F6 |
| Timetable | Card + “No schedule yet” | future |
| Quick links | Row: Chat · Fees · Leave | F7, F14, F11 |

## API (`apps/api`)

| PRD need | Path | Notes | AC |
|----------|------|-------|-----|
| List linked children | `GET /v1/linked-contact/children` | Cursor pagination; `q` search when N large; omits frozen | 2, 4, 6, 7 |
| Set active child | `PUT /v1/me/active-child` | Body `{ student_id }`; 403 if no active link | 3, 8 |
| Dashboard shell | `GET /v1/linked-contact/dashboard` | Uses session active child; placeholder sections | 5 |
| Session context | `GET /v1/me` | Extend with `active_student_id` + summary when LinkedContact | 3 |

**Pagination (AC 7):** default `limit=20`, cursor opaque; search `q` filters display name server-side.

## Shared i18n (`packages/i18n`)

| Key | EN (stub) | ML (stub) |
|-----|-----------|-----------|
| `parent.switch.title` | Choose a child | കുട്ടിയെ തിരഞ്ഞെടുക്കുക |
| `parent.switch.search` | Search children | കുട്ടികളെ തിരയുക |
| `parent.switch.empty_frozen` | Contact the school office | സ്കൂൾ ഓഫീസുമായി ബന്ധപ്പെടുക |
| `parent.dashboard.score` | Overall score | മൊത്തം മാർക്ക് |
| `parent.dashboard.attendance` | Attendance | ഹാജർ |
| `parent.dashboard.timetable` | Timetable | ടൈംടേബിൾ |
| `parent.tab.home` | Home | Home |
| `parent.tab.chat` | Chat | Chat |
| `parent.tab.fees` | Fees | Fees |
| `parent.tab.more` | More | More |

## Out of scope (F5)

- Admin web screens
- Live attendance/marks/chat/fees data
- Teacher mode tabs (unchanged stub)
- Netflix-style visual polish (note in PRD — later pass)
