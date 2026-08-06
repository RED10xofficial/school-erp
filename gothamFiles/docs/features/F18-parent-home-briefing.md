# F18 — Parent home briefing

## User Story
As a LinkedContact, I want a home screen that shows today's attendance, recent exam marks total, and latest 3 announcements for my active child so I get a quick daily snapshot without navigating deeper.

## Acceptance Criteria
1. Home shows today's attendance status (present/absent/unmarked) for active child.
2. Home shows defined-exam marks total (latest exam) when published.
3. Home shows latest 3 announcements (newest first) with type chips.
4. Each card deep-links to its source screen (attendance calendar, marks, announce inbox).
5. No hollow homework/timetable cards — only show data that exists.

## Screens
- mobile/parent-home → briefing cards · AC: 1–5

## Edge Cases & Error States
- [edge case] No attendance marked yet today → show "Unmarked" status
- [edge case] No exams published → hide marks card entirely
- [edge case] No announcements → show empty state message

## Security
- [x] Auth required: Y — LinkedContact only; child scoped via active child context

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- Teacher home screen
- Custom card ordering

## Risk
- Level: medium

## Dependencies
- F5, F6, F19, F20, F21, F22
