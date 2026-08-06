# F22 — Screen map (sub-step 0)

> PRD screens → React Native mobile (pre-auth): splash → welcome → login.

## UX brief (warm liquid-glass)

| Lens | Decision |
|------|----------|
| Purpose | Give users a premium warm liquid-glass first impression and a clear “Get started” CTA. |
| Audience | Pre-auth mobile users (Teacher / LinkedContact). |
| Visual tone | Warm cream ambient (`#F7F4EF`), frosted translucent card, teal accent (`#00756E`), soft rounded corners + specular highlights. |
| Accessibility | WCAG AA contrast on light surfaces; focusable CTA remains readable. |
| Fidelity | Real React Native at build; no HTML mockups. |

## Requirements reflect-back (AC 1–2 only)

1. `mobile/splash`: brand card + loader in warm ambient background (AC 1).
2. `mobile/welcome`: same liquid-glass language with brand + tagline + CTA button (AC 2).
3. Both cards scale by padding (no fixed width) and keep consistent corner radii/shadows across iOS/Android blur fallback.
4. No auth-required behavior in these screens (they only drive the auth flow to login).
5. Visual assets from the reference are decorative; v1 uses branding + frosted card (no character stickers).

## Mobile — splash + welcome

| PRD screen | Nav/flow | Layout | RN components | Tokens / i18n | AC |
|------------|-----------|--------|----------------|---------------|----|
| `mobile/splash` | `App.tsx`: `authFlow: 'splash'` | Warm ambient background + frosted glass card + teal loader | `SplashScreen.tsx`, `LiquidGlassAmbientBackground`, `LiquidGlassCard` | `auth.mobile.splashTagline`; `glassLight.*`; `colors.primaryAccent` | 1 |
| `mobile/welcome` | `App.tsx`: `authFlow: 'welcome'` | Warm ambient + frosted translucent card + brand + tagline + CTA | `WelcomeScreen.tsx`, `LiquidGlassAmbientBackground`, `LiquidGlassCard` | `auth.mobile.welcome.title|subtitle|cta` | 2 |

## Implementation anchors (apps/mobile)

- `apps/mobile/src/screens/SplashScreen.tsx`: replace legacy hero splash with frosted brand slab + loader.
- `apps/mobile/src/screens/WelcomeScreen.tsx`: replace legacy hill layout with frosted card + CTA.
- `apps/mobile/src/App.tsx`: adjust `StatusBar` style for light surfaces (splash/welcome only).

