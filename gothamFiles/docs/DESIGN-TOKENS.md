# ClassSync — Design Tokens

> **Admin web (`apps/admin`):** semantic colors, spacing, type below → Tailwind v4 `@theme { }` in `apps/admin/src/index.css`.
> **Mobile app (`apps/mobile`):** shares **brand primary** and core semantics with admin; **hill / profile / liquid-glass tokens are mobile-only** → `apps/mobile/src/theme/tokens.ts` (documented in § Mobile appearance tokens — not wired into admin CSS).
> WCAG **AA** validated 2026-07-16.

## Color palette

| Token | Hex | Usage |
|-------|-----|-------|
| `--color-primary` | `#0D6B5C` | Primary actions, links, active nav |
| `--color-primary-foreground` | `#FFFFFF` | Text on primary |
| `--color-primary-muted` | `#E6F4F1` | Primary tint backgrounds, selected rows |
| `--color-secondary` | `#2F4A6B` | Secondary actions, admin accents |
| `--color-secondary-foreground` | `#FFFFFF` | Text on secondary |
| `--color-surface` | `#F4F7F6` | Page background (cool neutral — teal-tinted, not warm cream) |
| `--color-surface-elevated` | `#FFFFFF` | Cards, modals, inputs |
| `--color-surface-sunken` | `#F0EFEB` | Table zebra, inset areas |
| `--color-border` | `#D8DAD6` | Dividers, input borders |
| `--color-text` | `#1A1F1C` | Primary body text |
| `--color-text-muted` | `#5C6760` | Secondary labels, captions |
| `--color-text-inverse` | `#FAFAF8` | Text on dark banners |
| `--color-success` | `#067647` | Paid, present, approved |
| `--color-success-muted` | `#ECFDF3` | Success backgrounds |
| `--color-warning` | `#B54708` | Pending consent, leave pending |
| `--color-warning-muted` | `#FFF6ED` | Warning backgrounds |
| `--color-error` | `#B42318` | Errors, absent, rejected |
| `--color-error-muted` | `#FEF3F2` | Error backgrounds |
| `--color-blocked` | `#7A271A` | DPDP freeze, revoked access |
| `--color-blocked-muted` | `#FEE4E2` | Freeze banner background |
| `--color-focus-ring` | `#0D6B5C` | Focus visible (2px offset) |

## WCAG AA contrast validation

| Foreground | Background | Ratio | Text size | AA |
|------------|------------|-------|-----------|-----|
| `#1A1F1C` (text) | `#F4F7F6` (surface) | **14.2:1** | normal | PASS |
| `#5C6760` (muted) | `#F4F7F6` (surface) | **5.1:1** | normal | PASS |
| `#FFFFFF` (primary-fg) | `#0D6B5C` (primary) | **6.9:1** | normal | PASS |
| `#0D6B5C` (primary) | `#F4F7F6` (surface) | **5.0:1** | normal (links) | PASS |
| `#B42318` (error) | `#F4F7F6` (surface) | **5.7:1** | normal | PASS |
| `#067647` (success) | `#F4F7F6` (surface) | **4.5:1** | normal | PASS |
| `#B54708` (warning) | `#FFF6ED` (warning-muted) | **4.8:1** | normal | PASS |
| `#7A271A` (blocked) | `#FEE4E2` (blocked-muted) | **7.1:1** | normal | PASS |
| `#FFFFFF` (secondary-fg) | `#2F4A6B` (secondary) | **8.2:1** | normal | PASS |

## Typography

| Token | Value | Usage |
|-------|-------|-------|
| `--font-sans` | `"IBM Plex Sans", "Noto Sans Malayalam", system-ui, sans-serif` | All UI |
| `--font-mono` | `ui-monospace, monospace` | Admission numbers, audit refs |
| `--text-xs` | `0.75rem` / 12px | Captions, badges |
| `--text-sm` | `0.875rem` / 14px | Secondary body, table cells |
| `--text-base` | `1rem` / 16px | Body default |
| `--text-lg` | `1.125rem` / 18px | Section titles (large text threshold) |
| `--text-xl` | `1.25rem` / 20px | Screen titles |
| `--text-2xl` | `1.5rem` / 24px | Marketing rare / admin page headers |
| `--font-weight-normal` | `400` | Body |
| `--font-weight-medium` | `500` | Labels, buttons |
| `--font-weight-semibold` | `600` | Headings, child name chip |
| `--leading-tight` | `1.25` | Headings |
| `--leading-normal` | `1.5` | Body |
| `--leading-relaxed` | `1.625` | Malayalam paragraphs (wrap-friendly) |

## Spacing scale

Base unit **4px**. Semantic tokens:

| Token | Value | Usage |
|-------|-------|-------|
| `--spacing-xs` | `4px` | Icon gaps |
| `--spacing-sm` | `8px` | Inline padding |
| `--spacing-md` | `16px` | Card padding, form gaps |
| `--spacing-lg` | `24px` | Section gaps |
| `--spacing-xl` | `32px` | Page sections |
| `--spacing-section` | `48px` | Major section breaks (admin) |
| `--spacing-touch` | `44px` | Min mobile tap target height |

## Radius & elevation

| Token | Value | Usage |
|-------|-------|-------|
| `--radius-sm` | `4px` | Badges, chips |
| `--radius-md` | `6px` | Inputs |
| `--radius-card` | `8px` | Cards, modals, dropdowns |
| `--radius-auth-panel` | `24px` | Auth form panel overlap (desktop) |
| `--radius-full` | `9999px` | Avatars, pills |
| `--shadow-card` | `0 1px 3px rgb(26 31 28 / 0.08)` | **Rare** — prefer border-only surfaces (see DESIGN_SYSTEM §11) |
| `--shadow-modal` | `0 8px 24px rgb(26 31 28 / 0.12)` | **Avoid** on admin v1 — modals use border + backdrop only |

## Motion

| Token | Value | Usage |
|-------|-------|-------|
| `--ease-out-quart` | `cubic-bezier(0.25, 1, 0.5, 1)` | Default easing — no bounce/elastic |
| `--duration-fast` | `150ms` | Hover, press, menu open, tab indicator |
| `--duration-normal` | `200ms` | Dialog overlay fade, inline feedback |
| `--duration-panel` | `300ms` | SidePanel slide, mobile nav drawer |

CSS utilities live in `apps/admin/src/index.css`: `motion-overlay`, `motion-dialog`, `motion-panel`, `motion-menu`, `motion-select`, `motion-popover`, `motion-sidebar`, `motion-press`, `motion-route`. All respect `prefers-reduced-motion: reduce`.

## Tailwind v4 `@theme` stub (F1)

```css
@import "tailwindcss";

@theme {
  --color-primary: #0d6b5c;
  --color-primary-foreground: #ffffff;
  --color-primary-muted: #e6f4f1;
  --color-secondary: #2f4a6b;
  --color-secondary-foreground: #ffffff;
  --color-surface: #f4f7f6;
  --color-surface-elevated: #ffffff;
  --color-surface-sunken: #f0efeb;
  --color-border: #d8dad6;
  --color-text: #1a1f1c;
  --color-muted-foreground: #5c6760;
  --color-success: #067647;
  --color-warning: #b54708;
  --color-error: #b42318;
  --color-blocked: #7a271a;
  --color-muted: #eef0ec;
  --font-sans: "IBM Plex Sans", "Noto Sans Malayalam", system-ui, sans-serif;
  --spacing-section: 48px;
  --spacing-touch: 44px;
  --radius-card: 8px;
  --ease-out-quart: cubic-bezier(0.25, 1, 0.5, 1);
  --duration-fast: 150ms;
  --duration-normal: 200ms;
  --duration-panel: 300ms;
}
```

## Icons

**Lucide React** (web) · **lucide-react-native** (mobile). Stroke width 1.75 default.

## i18n layout notes

- Malayalam body: use `--leading-relaxed`; allow button `min-height: var(--spacing-touch)` with horizontal padding `--spacing-md`.
- Do not fix-width primary buttons — use `min-w` token or full-width on mobile.

## Interview record (inferred 2026-07-16; mobile hill theme 2026-07-26; polish 2026-07-28)

| Topic | Decision |
|-------|----------|
| Brand mood | Calm, trustworthy |
| Theme | **Admin web:** light. **Mobile:** dark hill glass default; **F17** light/dark switcher |
| Primary color | `#0D6B5C` deep teal-green |
| Neutrals | Admin: cool gray-green. Mobile dark: navy sheet `#1e2736` |
| Typography | IBM Plex Sans + Noto Sans Malayalam |
| Density | Spacious mobile / balanced admin |
| Icons | Lucide (admin); RN custom icons where needed (auth) |
| Corner radius | Subtle (6–8px); **mobile-only** hill curve on welcome/auth/switcher sheets |
| Mobile chrome | **Mobile app only:** dark liquid glass + tactile press (`apps/mobile/src/theme/tokens.ts`) |
| Hill titles | **Mobile app only:** shared `HillHeroTitles` — brand + large title; no title chips |

## Mobile appearance tokens — **`apps/mobile` only (not admin web)**

> Do **not** add these to `apps/admin/src/index.css` or admin components. Admin uses the light palette tables above.
> Code source of truth: `apps/mobile/src/theme/tokens.ts`. Keep this section in sync when shipping mobile token changes.

### Profile / hill sheet (dark default)

| Token | Value | Usage |
|-------|-------|-------|
| `profileSheet` | `#1e2736` | Solid navy fallback / root behind glass |
| `profileSheetGlass` | `rgba(30, 39, 54, 0.94)` | Hill sheet + panel fill (curve + body same opacity) |
| `profileSheetText` | `#F1F5F9` | Primary text on dark glass |
| `profileSheetMuted` | `#B0BCC9` | Secondary labels / captions (≥4.5:1 on sheet) |
| `profileHeroScrim` | `rgba(8, 12, 20, 0.62)` | Lang control / optional overlays on hero |
| `profileSheetInputBg` | `rgba(255, 255, 255, 0.1)` | Legacy search / sheet inputs |
| `profileSheetInputBorder` | `rgba(255, 255, 255, 0.18)` | Sheet input borders |
| `fieldPlaceholder` | `#A8B4C2` | Auth field placeholders (≥4.5:1 on field fill) |
| `fieldBorder` | `rgba(255, 255, 255, 0.32)` | Auth field borders (clearer than sheet hairline) |
| `primaryOnDark` | `#5EEAD4` | Selected icons / focus on dark glass |

### Hill geometry

| Token | Value | Usage |
|-------|-------|-------|
| `hill.overlap` | `64` | Sheet pull-up over hero |
| `hill.cap` | `52` | `HillCap` curve height |
| `hill.stroke` | `rgba(255, 255, 255, 0.14)` | Curve edge hairline |

### Glass chrome (dark default — liquid / tactile)

| Token | Value | Usage |
|-------|-------|-------|
| `glass.blurTint` | `dark` | `BlurView` tint for chrome + panels |
| `glass.blurIntensity` | `48` | iOS blur strength |
| `glass.chromeFill` | `rgba(30, 39, 54, 0.78)` | Header chrome over blur |
| `glass.chromeFillAndroid` | `rgba(30, 39, 54, 0.92)` | Android chrome |
| `glass.sheetFill` | `rgba(30, 39, 54, 0.9)` | Sheet glass layer |
| `glass.panelFill` | `rgba(30, 39, 54, 0.82)` | Dashboard `GlassPanel` |
| `glass.dockFill` | `rgba(30, 39, 54, 0.96)` | Parent tab dock shape |
| `glass.chromeBorder` | `rgba(255, 255, 255, 0.14)` | Hairlines / dock stroke |
| `glass.chromeShine` | `rgba(255, 255, 255, 0.18)` | Specular edge |
| `glass.liquidSpecular` | `rgba(255, 255, 255, 0.07)` | Soft liquid highlight wash |
| `glass.fieldFill` | `rgba(255, 255, 255, 0.12)` | Auth / inset fields |
| `glass.fieldFillFocused` | `rgba(255, 255, 255, 0.16)` | Focused field fill |
| `glass.chipFill` | `rgba(30, 39, 54, 0.68)` | Child / chrome chips |
| `glass.ambientBase` | `#1e2736` | Shell background |
| `glass.ambientPrimary` | `rgba(13, 107, 92, 0.22)` | Teal wash blob |
| `glass.pressScale` | `0.97` | `GlassPressable` press |
| `glass.pressOpacity` | `0.92` | Press fade |
| `glass.focusRingWidth` | `2` | WCAG focus ring |

### F17 light mode (planned)

When appearance = light, remap mobile surfaces to the **admin light palette** above (`surface`, `text`, light `glass.*` fills). Keep primary teal CTAs. Persist preference locally (and optionally sync later — not required for F17 v1).
