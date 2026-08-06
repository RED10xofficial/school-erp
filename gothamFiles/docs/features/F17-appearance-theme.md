# F17 — Appearance theme switcher

## User Story
As a mobile user, I want to choose light or dark appearance so the app matches my preference and persists across sessions.

## Acceptance Criteria
1. LinkedContact and Teacher can select light or dark theme in settings.
2. Preference persists locally and restores on next launch.
3. Admin web remains light-first (out of scope for dark admin in v1).

## Screens
- mobile/settings → theme toggle · AC: 1–2

## Edge Cases & Error States
- [edge case] Corrupt local preference → fall back to light theme

## Security
- [x] Auth required: Y — preference is per-user device storage + optional profile sync later

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- Admin web dark mode
- System auto theme (follow OS) — optional follow-up

## Risk
- Level: low
