# F11 — Screen map (sub-step 0)

> Parent apply/edit/delete; teacher approve/reject; admin override. Attendance sync on approve.

## Mobile — LinkedContact

| PRD screen | Route | Notes | AC |
|------------|-------|-------|-----|
| parent/leave | `/parent/leave` | List, apply multi-day range, edit/delete pending | 1, 5–6 |
| parent/attendance calendar | F19 | Range select entry to leave flow | 9 |

## Mobile — ClassTeacher

| PRD screen | Route | Notes | AC |
|------------|-------|-------|-----|
| teacher/leave | `/teacher/leave` | Pending queue; approve/reject | 2, 4, 7–8 |

## Admin web

| PRD screen | Route | Notes | AC |
|------------|-------|-------|-----|
| admin/leave | `/admin/leave` | Override approve/reject; audited | 3 |

## API

| Path | AC |
|------|-----|
| `POST/GET/PATCH/DELETE /v1/linked-contact/leave-applications` | 1, 5–6 |
| `GET/POST /v1/teacher/leave-applications` | 2, 4, 7–8 |
| `GET/POST /v1/admin/leave-applications` | 3 |
