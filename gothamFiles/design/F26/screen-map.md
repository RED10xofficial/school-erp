# F26 — Screen map (sub-step 0)

> Teacher mobile dashboard — aggregated home tab with class selector, stats, charts, and quick actions.

## Mobile — Teacher

| PRD screen | Route | Notes | AC |
|------------|-------|-------|-----|
| teacher/dashboard | Teacher home tab (default) | Greeting, role label, class selector | 1–2 |
| teacher/dashboard | same | Overview stats, attendance donut, performance charts | 3–6 |
| teacher/dashboard | same | Students needing attention, schedule, announcements teaser | 7–9 |
| teacher/dashboard | same | Quick actions → attendance, announce, chat | 9 |
| teacher/dashboard | same | Class switch refetches division payload | 12 |
| teacher/dashboard | same | Secondary-class (TeachingAssignment) layout | 13 |

## API

| Path | AC |
|------|-----|
| `GET /v1/teacher/dashboard?division_id=` | 10, 12 |
| `403` wrong mode / `404` no class context | 10 |

## i18n

| Surface | AC |
|---------|-----|
| `teacher.dashboard.*` keys (en + ml) | 11 |
