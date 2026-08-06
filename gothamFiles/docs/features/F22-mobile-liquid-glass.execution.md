# F22 — Mobile liquid-glass layout redesign — Execution packet

> Compact anchor for LEAN loops. PRD: `F22-mobile-liquid-glass.md`. Screen map: `gothamFiles/design/F22/screen-map.md`.

## Mission
Implement mobile splash + welcome liquid-glass screens using the warm cream ambient + frosted translucent card language (AC 1–2).

## Done when
- [AC 1] `mobile/splash`: ClassSync branding on warm cream ambient background, teal-accent logo, frosted glass card, and loading indicator.
- [AC 3] `mobile/login` · `mobile/forgot` · `mobile/reset`: adopt light liquid-glass tokens (frosted white panels, teal accents, warm cream ambient).
- [AC 4] `mobile/child-switcher` · `mobile/dashboard`: adopt light glass language (replaces legacy dark hill).
- [AC 5] Tab dock, headers, and panels use light `BlurView` tint with `glass.*` light tokens (DESIGN-TOKENS P001).
- [AC 6] All text pairs pass WCAG AA contrast on the new light surfaces.
- [AC 7] Admin web unchanged (mobile only).
- [AC 2] `mobile/welcome`: Same warm/liquid-glass language with frosted translucent card, brand + tagline, and CTA button.

## Deliverables

| Layer | Path |
|-------|------|
| Mobile | `apps/mobile/src/screens/{SplashScreen,WelcomeScreen}.tsx` |

## Security touch
none (pre-auth, no new data access)

## STOP WHEN
Splash + welcome render the AC 1–2 visuals and tap flows work end-to-end (splash -> welcome -> login).

## DO NOT
- Migrate login/forgot/reset, child-switcher, or dashboard shell in this sub-step.
