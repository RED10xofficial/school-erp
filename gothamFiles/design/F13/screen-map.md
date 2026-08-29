# F13 — Screen map (sub-step 0)

> Admin service catalogue + parent opt-in/waitlist. KV-backed; no payment UI until F14.

## UX brief

| Lens | Decision |
|------|----------|
| **Purpose** | Admin publishes optional extras with capacity; parents opt in or join waitlist for active child. |
| **Audience** | Admin (web desk); LinkedContact (mobile, active child). |
| **Success** | Create/close offers; audience school or selected classes; parent sees eligible offers only; atomic seat/waitlist. |
| **Visual tone** | Dense admin DataTable + SidePanel; mobile glass cards — same tokens as F4/F10. |
| **Anchors** | School club signup sheet; F10 audience picker pattern (school vs scoped). |

---

## Admin web (`apps/admin`)

| PRD screen | Route | Layout | Components | AC |
|------------|-------|--------|------------|-----|
| admin/services | `/admin/services` | PageLayout list + SidePanel create/edit | DataTable, SidePanel, Badge, ConfirmDialog, Toast | 1, 4, 8, 10 |
| waitlist promote | same route | row action | ConfirmDialog | 8 |

**SidePanel fields:** title, description, audience (school \| classes), class multi-select, capacity, optional fee amount (informational until F14), open/closed.

---

## Mobile — LinkedContact

| PRD screen | Nav | Notes | AC |
|------------|-----|-------|-----|
| parent/services | ParentServicesScreen | Eligible offers only; opt-in / waitlist; frozen blocks | 2–3, 5–7, 9 |

---

## API (`gothamFiles/openapi/f13.yaml`)

| Path | Notes | AC |
|------|-------|-----|
| `POST/GET/PATCH /v1/admin/services` | CRUD + audience | 1, 10 |
| `POST …/promote-waitlist` | Admin promote | 8 |
| `GET/POST /v1/linked-contact/services` | List + opt-in | 2–3, 5–7, 10 |
