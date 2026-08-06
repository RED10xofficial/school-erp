# F10 — Screen map (sub-step 0)

> Admin web compose + parent read (reuse F8 feed). No HTML mockups. Teacher class announce stays F8.

## UX brief (Impeccable shape)

| Lens | Decision |
|------|----------|
| **Purpose** | Admin sends one authoritative notice to school, class, division, or one student; parents read in child context. |
| **Audience** | Admin (web, office desk); LinkedContact (mobile, existing announce feed). |
| **Success** | Pick audience → send → see skipped/undeliverable count; targeted parents see it; non-Admin 403; unknown audience 422. |
| **Visual tone** | Office notice board — AppShell + DataTable; no marketing hero; same calm tokens as F4 roster. |
| **Anchors** | School circular (audience first), F8 teacher compose (title + body), Gmail subject scan. |
| **Fidelity** | Production React admin at build; sub-step 0 locks routes + IA only. |

---

## Admin web (`apps/admin`)

| PRD screen | Route | Layout | Components | AC |
|------------|-------|--------|------------|-----|
| admin/announcements | `/admin/announcements` | PageLayout list (newest first) + primary “New announcement” | AppShell, DataTable, SidePanel, FieldSelect, Badge, Toast, ErrorState | 1, 3–4, 6–7 |
| admin correction | SidePanel on sent row | Title/body prefilled as follow-up; `in_reply_to` original id | same primitives | 7 |

**Compose SidePanel:**

```
Audience     [ school | class | division | student ]
Scope        [ class / division / student picker — hidden when school ]
Title        [                                        ]
Message      [                                        ]
             [                                        ]
             [ Send ]     Delivered N · Skipped M (after send)
```

**States:**

| State | UI | AC |
|-------|-----|-----|
| Non-Admin | route 403 / ErrorState | 4 |
| Unknown class/division/student | inline 422 on picker/submit | 6 |
| Frozen in audience | Toast skipped count; row still stored | 3 |
| Correction | new row linked to original; original unchanged | 7 |

---

## Mobile — LinkedContact (reuse F8)

| PRD screen | Nav | Notes | AC |
|------------|-----|-------|-----|
| parent/announcements | `ParentAnnouncementsScreen` | Active-child feed already lists class announces; F10 adds school / class / division / student-targeted admin rows | 2, 5 |
| F21 inbox | later | Search + All/General/Marks chips — not F10 | — |

Frozen LinkedContact: omitted from delivery; feed stays silent (CONSTRAINTS).

---

## API (`apps/api` — sub-step 1)

| Need | Path | Notes | AC |
|------|------|-------|-----|
| Create (Admin) | `POST /v1/admin/announcements` | Body `{ title, body, audience, class_id?, division_id?, student_id? }`; rate limited; return skipped count | 1, 3–4, 6–7 |
| List (Admin) | `GET /v1/admin/announcements` | Cursor newest first | 1, 7 |
| Correction | `POST /v1/admin/announcements` with `in_reply_to` | No PATCH rewrite of sent body | 7 |
| Parent feed | `GET /v1/linked-contact/announcements` | Extend F8 feed with admin audience scopes | 2, 5 |

---

## AC coverage

| AC | Surface |
|----|---------|
| 1 | Admin compose + POST audience enum |
| 2 | Parent feed (non-frozen) |
| 3 | Create response skipped count |
| 4 | POST 403 non-Admin |
| 5 | Student audience → all active LinkedContacts of that student |
| 6 | 422 unknown audience ref |
| 7 | Correction follow-up row |

## Out of scope (F10)

- ClassTeacher announce (F8)
- SMS / push provider
- F21 search/chips inbox UX
- Silent rewrite of sent announcements
