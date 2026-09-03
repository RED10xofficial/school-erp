# F17 — Appearance theme switcher — Execution packet

> PRD: `F17-appearance-theme.md`. Screen map: `gothamFiles/design/F17/screen-map.md`.

## Mission
Let LinkedContact and Teacher pick light or dark mobile appearance; persist locally; restore on launch. Admin web stays light.

## Done when
- [AC 1] Parent More + Teacher More show appearance control (light / dark).
- [AC 2] Choice persists in AsyncStorage (`appearance:v1`); restores before first paint where feasible.
- [AC 3] No admin web changes.
- [edge] Invalid stored value → light default.

## Deliverables

| Layer | Path |
|-------|------|
| Theme context | `apps/mobile/src/theme/ThemeProvider.tsx` (or `useAppearance.ts`) |
| Storage | `apps/mobile/src/lib/appearance-storage.ts` |
| UI | `ParentMoreScreen.tsx`, `TeacherMoreScreen.tsx` — appearance row |
| i18n | `appearance.light`, `appearance.dark`, `appearance.title` (en + ml) |
| Tests | `apps/mobile/src/lib/appearance-storage.test.ts` (unit) |

## Security touch
Device-local preference only — no API, no PII in storage key.

## STOP WHEN
Toggle in settings switches shell tokens live; relaunch restores last choice.

## DO NOT
- Admin dark mode
- OS auto-theme (follow system)
- Server profile sync (future)
