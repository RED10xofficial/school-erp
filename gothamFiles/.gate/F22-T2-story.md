# Story — F22 T2

> Fox-compiled — wave/Robin read this only, not full PRD.

## Mission
[AC 3] `mobile/login` · `mobile/forgot` · `mobile/reset`: adopt light liquid-glass tokens (frosted white panels, teal accents, warm cream ambient).

## Acceptance
- AC 3

## Deliverables
- mobile: `apps/mobile/src/screens/{SplashScreen,WelcomeScreen}.tsx`

## PRD excerpt
```
# F22 — Mobile liquid-glass layout redesign

## User Story
As a mobile user (LinkedContact or Teacher), I want a warm, premium, tactile liquid-glass visual experience so the app feels trustworthy and modern from the first splash screen.

## Acceptance Criteria
1. Splash screen shows ClassSync branding on warm cream ambient background with frosted glass card, teal accent logo, and loading indicator — matches reference image aesthetic.
2. Welcome screen continues the liquid-glass language: frosted translucent card on warm background, brand + tagline + CTA button.
3. Auth screens (login, forgot, reset) adopt light liquid-glass tokens (frosted white panels, teal accents, warm cream ambient).
4. Child switcher / dashboard shell adopts light glass language (replaces legacy dark hill).
5. Tab dock, headers, and panels use light `BlurView` tint with `glass.*` light tokens from DESIGN-TOKENS.md P001.
6. All text pairs pass WCAG AA contrast on new light surfaces.
7. Admin web unchanged — mobile only.

## Screens
- mobile/splash → brand card + loader · AC: 1
- mobile/welcome → glass card + tagline + CTA · AC: 2
- mobile/login · mobile/forgot · mobile/reset → light glass panels · AC: 3
- mobile/child-switcher · mobile/dashboard → light glass shell · AC: 4–5

## Design Reference
- `gothamFiles/docs/assets/mobile-liquid-glass-splash-ref-2026-07-29.png`
- Concept: tactile / liquid-glass realism — warm cream (#F7F4EF) ambient, frosted white translucent panels, teal (#00756E) accents, soft rounded corners, specular highlights

## Edge Cases & Error States
- [edge case] Android BlurView fallback — use semi-opaque white fill matching token `glass.chromeFillAndroid`
- [edge case] Small screen (<360dp width) — glass card scales with padding, no fixed width

## Security
- [x] Auth required: N — splash/welcome are pre-auth; auth screens enforce own auth
- No new data exposure

## Feature flag
- Required: N

## Out of Scope (this feature)
- Dark mode (F17 — ships as alternate remap of same glass language)
- School display-name branding — later feature
- Character illustrations / stickers from reference image — decorative, not v1

```

## STOP WHEN
Task scope done, lint-clean, no yaml edits.

## DO NOT
Extra scope, abstractions, project-status.yml flags.
