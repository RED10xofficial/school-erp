# F17 — Screen map (sub-step 0)

> Mobile light/dark appearance toggle — local persistence only; admin web unchanged.

## Mobile — LinkedContact

| PRD screen | Route | Notes | AC |
|------------|-------|-------|-----|
| parent/settings (More tab) | `ParentMoreScreen` | Appearance row: Light / Dark segmented control | 1–2 |
| parent shell | all tabs | Theme context remaps `colors` + `glass` tokens on change | 1–2 |

## Mobile — Teacher

| PRD screen | Route | Notes | AC |
|------------|-------|-------|-----|
| teacher/settings (More tab) | `TeacherMoreScreen` | Same appearance control as parent | 1–2 |
| teacher shell | all tabs | Shared theme provider at app root | 1–2 |

## Storage

| Key | Value | AC |
|-----|-------|-----|
| `appearance:v1` in AsyncStorage | `'light' \| 'dark'` | 2 |
| corrupt / unknown | fall back to `light` | edge |

## Out of scope

| Surface | Notes | AC |
|---------|-------|-----|
| Admin web | Light-first unchanged | 3 |
| System / OS auto theme | Follow-up | — |

## Token source

| Layer | Path |
|-------|------|
| Light default | `apps/mobile/src/theme/tokens.ts` → `glassLight`, `colors` |
| Dark remap | `glassDark` + dark text/on-dark semantic colors |
| Provider | new `ThemeProvider` wrapping authenticated shell |
