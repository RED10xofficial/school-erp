# F19 — Parent attendance glass calendar

## User Story
As a LinkedContact, I want a month calendar showing my child's attendance with color-coded borders (present/leave/absent/unmarked) so I can see patterns at a glance and apply for leave from future dates.

## Acceptance Criteria
1. Month calendar renders with date cells color-bordered by attendance status.
2. Past dates show present (green), absent (red), leave (amber), unmarked (gray).
3. Future dates are bare but tappable — tapping opens F11 leave application flow.
4. Month navigation (prev/next) works smoothly.

## Screens
- mobile/parent-attendance-calendar → `ParentAttendance` tab · `MonthCalendarHeader`, `AttendanceMonthGrid`, `AttendanceDayCell`, `GlassPanel`, `GlassPressable` · AC: 1–4
- mobile/parent-attendance-calendar → future day tap → `ParentLeaveApply` (F11) with prefilled dates · AC: 3

## Edge Cases & Error States
- [edge case] Month with no attendance data → all cells unmarked/gray
- [edge case] Holidays / weekends → no attendance expectation, neutral style

## Security
- [x] Auth required: Y — LinkedContact; child-scoped

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- Teacher attendance calendar
- Yearly summary view

## Risk
- Level: medium

## Dependencies
- F6, F22
