# F21 — Parent announce inbox

## User Story
As a LinkedContact, I want a full searchable announcement inbox with filter chips (All/General/Marks) so I can find past announcements easily.

## Acceptance Criteria
1. Full announce list renders newest-first with pagination/scroll.
2. Search by keyword filters announcements.
3. Filter chips: All, General, Marks — filters by announcement type.
4. Home teaser (via F18) shows latest 3; tapping opens this inbox.

## Screens
- mobile/parent-announce-inbox → list + search + chips · AC: 1–4

## Edge Cases & Error States
- [edge case] No announcements → empty state with message
- [edge case] Search with no results → "No matching announcements"

## Security
- [x] Auth required: Y — LinkedContact; child-scoped; frozen contacts excluded

## Architecture class
- Class: fan-out
- Peak load (this feature): inbox read of F8/F10/F20; ~200 concurrent on results day
- Write path (planned): none — writes owned by F8/F10/F20
- Read path (planned): REST paginated inbox + search/chips
- ADR required: N

## Non-functional
- p95 latency target: < 400 ms list/search
- Sustained write rate: N/A (read surface)
- Fan-out ceiling: same as upstream announce writers
- Degradation: empty state; search no-match copy
- Load test stub: none at school scale

## Feature flag
- Required: N

## Out of Scope (this feature)
- Teacher announcement management (F8/F10)
- Push notification preferences

## Risk
- Level: medium

## Dependencies
- F8, F20, F22
