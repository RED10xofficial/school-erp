# F8 — Screen map (sub-step 0)

> PRD screens → React Native mobile only (ClassTeacher + LinkedContact). No Admin web in F8. No HTML mockups.

## UX brief (Impeccable shape — inferred, Bruce *proceed*)

| Lens | Decision |
|------|----------|
| **Purpose** | ClassTeacher sends one authoritative notice to their main class; parents read school notices scoped to their child. |
| **Audience** | ClassTeacher (mobile, between periods); LinkedContact (mobile, scan feed on child context). |
| **Success** | Compose → send with deliverable count; parent sees title + body + date; wrong teacher or validation fails closed. |
| **Visual tone** | Notice board — calm tokens from F5/F7; title weight + date caption; no marketing hero. |
| **Anchors** | School notice pinboard (title-first), Gmail subject line (scan), WhatsApp broadcast list (one-way read). |
| **Fidelity** | Production RN at build; sub-step 0 locks routes + IA only. |

---

## Requirements reflect-back (5 bullets)

1. **Who:** ClassTeacher creates; LinkedContacts of students in that class/division read; non–ClassTeacher gets 403 on create.
2. **Scope:** Exactly the teacher’s **main** class/division from `class_teachers` — no picker for other classes.
3. **Delivery:** Non-frozen LinkedContacts see the announcement; frozen skipped with **skipped count** on create response.
4. **History:** Past announcements stay visible after ClassTeacher reassignment; **new** creates require current ClassTeacher.
5. **v1 correction:** No silent edit — follow-up/correction announcement pattern (same as F10 note); empty title/body → 422.

---

## Mobile — Teacher (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| teacher/announce | `TeacherAnnounceList` | **More** tab → stack push | Scroll feed (newest first) + FAB compose | `GlassPressable` rows, `EmptyState`, `LoadingState`, `ErrorState`, `Banner` (not ClassTeacher) | `spacing.touch`, keys `teacher.announce.*` | 1, 4, 5 |
| teacher/announce compose | `TeacherAnnounceCompose` | Stack push from list | Title field + multiline body + primary send | `AuthField`-style inset fields, `GlassPrimaryButton`, inline validation, post-send summary (delivered/skipped) | keys `teacher.announce.*` | 1, 6, 7 |

**Navigation flow (ponytail: More hub until DESIGN_SYSTEM §1 “Announce” tab ships):**

```
TeacherTabs
├── Attendance
├── Chat → ChatThread
└── More → TeacherMoreScreen
         └── TeacherAnnounceList
             └── TeacherAnnounceCompose
```

**TeacherAnnounceCompose layout:**

```
┌─────────────────────────────────┐
│ ←  Announce · 5A                  │  ← class/division read-only chip
├─────────────────────────────────┤
│ Title                             │
│ [________________________]        │
│ Message                           │
│ [                          ]      │
│ [                          ]      │
├─────────────────────────────────┤
│ [ Send to class ]                 │  ← disabled until valid; block double-send
└─────────────────────────────────┘
```

**States:**

| State | UI | AC |
|-------|-----|-----|
| Not ClassTeacher | `Banner` blocked on list + compose | 3, 4 |
| Send success | Toast + summary “Delivered N · Skipped M” | 2, 6 |
| Validation | Inline errors title/body required | 7 |
| History after reassignment | List shows prior author labels; create uses current assignment | 5 |

---

## Mobile — LinkedContact (`apps/mobile`)

| PRD screen | Nav name | Stack / tab | Layout | Components | Tokens / i18n | AC |
|------------|----------|-------------|--------|------------|---------------|-----|
| parent/announcements | `ParentAnnouncementsScreen` | Stack from Home card / quick link | Cursor list: title, date, body preview | `GlassPanel` rows, `EmptyState`, `LoadingState`, `ErrorState`, pull-to-refresh | keys `parent.announce.*` | 2, 6 |
| parent/announcement detail | `ParentAnnouncementDetail` | Stack push (optional v1: expand row inline) | Full body + published_at + author role label | `Banner` if frozen context | shared `announce.*` | 2 |

**Flow:** `ParentHome` → tap **Announcements** (dashboard section or quick link) → `ParentAnnouncementsScreen` for **active child**. Frozen child: omit from switcher (F5); feed API 403 → `EmptyState`.

---

## API (`apps/api` — sub-step 1 OpenAPI)

| Need | Path | Notes | AC |
|------|------|-------|-----|
| Create (ClassTeacher) | `POST /v1/teacher/announcements` | Body `{ title, body }`; scope derived from caller’s `class_teachers`; plain text v1; rate limited | 1–4, 6–7 |
| List (ClassTeacher history) | `GET /v1/teacher/announcements` | Cursor `published_at DESC`; class scoped | 5 |
| Parent feed | `GET /v1/linked-contact/announcements` | Active child; merges class-targeted (+ later F10 school/admin) | 2, 6 |
| Dashboard entry (optional) | extend `GET /v1/linked-contact/dashboard` | Section `announcements` with `href: '/parent/announcements'` + latest title | 2 |

**Data:** `announcements` + `announcement_targets` (class_id, division_id) per DATABASE.md; scope enum `class_division` (or `division` with targets). Enqueue `notifications_outbox` for non-frozen LinkedContacts (same pattern as F6 re-notify).

---

## Shared i18n (`packages/i18n`)

| Key | EN (stub) |
|-----|-----------|
| `teacher.announce.title` | Announcements |
| `teacher.announce.compose` | New announcement |
| `teacher.announce.fieldTitle` | Title |
| `teacher.announce.fieldBody` | Message |
| `teacher.announce.send` | Send to class |
| `teacher.announce.deliveredSummary` | Delivered to {{count}} guardians |
| `teacher.announce.skippedSummary` | Skipped {{count}} (frozen) |
| `teacher.announce.notClassTeacher` | You can’t announce for this class — contact the office |
| `parent.announce.title` | Announcements |
| `parent.announce.empty` | No announcements yet |
| `parent.announce.frozen` | Announcements unavailable — contact the school |

---

## AC coverage check

| AC | Screen / surface |
|----|------------------|
| 1 | TeacherAnnounceCompose + POST |
| 2 | ParentAnnouncementsScreen + outbox delivery |
| 3 | POST 403 non–ClassTeacher |
| 4 | No audience picker — server derives single class |
| 5 | GET history + create auth uses current ClassTeacher |
| 6 | Create response skipped count; frozen omitted from feed |
| 7 | 422 validation on create |

## Out of scope (F8)

- Admin school-wide announce (F10)
- SubjectTeacher announce
- Rich HTML / attachments
- Teacher web UI (CONSTRAINTS — teacher mobile only)
