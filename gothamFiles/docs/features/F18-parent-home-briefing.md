# F18 — Parent home dashboard

## User Story
As a LinkedContact, I want a glass dashboard home for my active child — matching the ClassLink reference (`ref-parent-home.png`) — with KPI stats, performance charts, class rank, extracurricular activities, teacher announcements, and quick actions so I get a full school snapshot without drilling in.

## Acceptance Criteria
1. **Hero** — ClassLink brand mark, locale flag, time-based greeting with child name, Malayalam motivational subtext from API.
2. **KPI row** — Three glass stat cards: Marks (% + encouragement), Attendance (% + encouragement), Study hours (duration + encouragement); show `—` when no data.
3. **Charts row** — Subject Performance (line chart) and Recent Tests (bar chart) side-by-side; in-card empty copy when no published marks.
4. **Insight row** — Class rank card (#N in class, tier/trend or placeholder) and Extra-Curricular activities list (or empty state).
5. **Announcements** — Teachers' Announcements card with up to 3 newest items (bullet, body, relative time) and View all → inbox.
6. **Quick actions** — Timetable, Homework, and Fee pill buttons deep-linking to calendar, marks, and fees respectively.

## Screens
- mobile/parent-home → full dashboard · AC: 1–6 · ref: `apps/mobile/src/assets/ref-parent-home.png`

## Edge Cases & Error States
- [edge case] No published marks → stat/chart show placeholder values and empty chart copy
- [edge case] No attendance history → attendance stat shows `—`
- [edge case] Rank not computed → rank card shows placeholder label
- [edge case] No announcements → empty state message in announcements card

## Security
- [x] Auth required: Y — LinkedContact only; child scoped via active child context

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- Custom card ordering
- Bottom tab bar redesign (F5 shell)

## Risk
- Level: medium

## Dependencies
- F5, F6, F19, F20, F21, F26 (dashboard payload)
