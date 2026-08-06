# ClassSync — Design Tokens

> **Admin web (`apps/admin`):** semantic colors, spacing, type below → Tailwind v4 `@theme { }` in `apps/admin/src/index.css`.
> **Mobile app (`apps/mobile`):** shares core semantics with admin; **liquid-glass / ambient tokens are mobile-only** → `apps/mobile/src/theme/tokens.ts` (documented in § Mobile appearance tokens — not wired into admin CSS).
> **P001 (2026-07-29):** Mobile default = **light liquid-glass**. **Rev 3 (2026-08-05):** mobile primary `#0A7F6B`, cream `#F7F3EA`, white glass border, CTA gradient. Admin primary remains `#0D6B5C` until brand sync.
> WCAG **AA** validated 2026-07-16 (admin pairs); **re-validate mobile light-glass pairs when F22 ships tokens**.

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

## Interview record (inferred 2026-07-16; mobile hill 2026-07-26; polish 2026-07-28; **liquid-glass pivot P001 2026-07-29**)

| Topic | Decision |
|-------|----------|
| Brand mood | Calm, trustworthy; mobile premium school warmth |
| Theme | **Admin web:** light. **Mobile:** **light liquid-glass default** (P001); **F17** optional dark remap of same glass language |
| Primary color | Admin `#0D6B5C`; **mobile rev 3** `#0A7F6B` (+ CTA gradient) — see § Mobile |
| Neutrals | Admin: cool gray-green. Mobile light: cream / warm off-white atmosphere + mint glass edges |
| Typography | IBM Plex Sans + Noto Sans Malayalam |
| Density | Spacious mobile / balanced admin |
| Icons | Lucide (admin); RN custom icons where needed (auth) |
| Corner radius | Admin subtle (6–8px); **mobile** high soft radii on frosted panels (liquid-glass slab) |
| Mobile chrome | **Mobile only:** light tactile liquid-glass (`apps/mobile/src/theme/tokens.ts`) |
| Branding | ClassSync; school display-name later (not F22) |

## Mobile appearance tokens — **`apps/mobile` only (not admin web)**

> Do **not** add these to `apps/admin/src/index.css` or admin components. Admin uses the light palette tables above.
> Code source of truth: `apps/mobile/src/theme/tokens.ts`. Implementation rules: `DESIGN_SYSTEM.md` §12 (iOS + Android).
> **Legacy dark hill / `profileSheet*` navy values** remain in code for F17 only — **not** the light default.

### Brand / surface (light default — rev 3)

| Token | Value | Usage |
|-------|-------|-------|
| `primary` (mobile) | `#0A7F6B` | Logo, labels, icons |
| `primaryCtaStart/Mid/End` | `#10BCA0` / `#38D9BC` / `#0EA88F` | CTA gradient |
| `primaryForeground` | `#FFFFFF` | Text on primary |
| `primaryMuted` | `#E6FBF5` | Soft teal washes / selected rows |
| `surface` | `#F7F3EA` | Warm cream page / ambient base |
| `surfaceElevated` | `#FFFFFF` / frost overlays | Raised content |
| `text` | `#0F3A33` | Body on light glass |
| `textMuted` | `#5A7A74` | Captions on light |

### Glass chrome (light default — liquid / tactile)

| Token | Value | Usage |
|-------|-------|-------|
| `glass.blurTint` | `light` | `BlurView` tint for chrome + panels |
| `glass.blurIntensity` | `18`–`26` (`22` default) | Frost strength; Android compensates with tint |
| `glass.chromeFill` | `rgba(255, 255, 255, 0.55)` | Header chrome over blur |
| `glass.chromeFillAndroid` | `rgba(255, 255, 255, 0.82)` | Android chrome |
| `glass.sheetFill` | `rgba(255, 255, 255, 0.55)` | Auth / switcher frosted slab |
| `glass.panelFill` | `rgba(255, 255, 255, 0.42)` | Dashboard `GlassPanel` |
| `glass.dockFill` | `rgba(255, 255, 255, 0.72)` | Tab dock |
| `glass.chromeBorder` | `rgba(255, 255, 255, 0.45)` | White glass edge |
| `glass.chromeShine` | `rgba(255, 255, 255, 0.22)` | Specular edge |
| `glass.tint` / `liquidSpecular` | `rgba(16, 188, 160, 0.14)` | Teal tint overlay |
| `glass.fieldFill` | `rgba(255, 255, 255, 0.72)` | Auth / inset fields |
| `glass.fieldFillFocused` | `rgba(255, 255, 255, 0.88)` | Focused field fill |
| `glass.ambientBase` | `#F7F3EA` | Shell background |
| `glass.ambientPrimary` | `rgba(16, 188, 160, 0.14)` | Teal wash blob |
| `glass.pressScale` | `0.97` | `GlassPressable` press |
| `glass.pressOpacity` | `0.92` | Press fade |
| `glass.focusRingWidth` | `2` | WCAG focus ring |

### Legacy dark hill (deprecated as default — migrate in F22)

| Token | Legacy value | Notes |
|-------|--------------|-------|
| `profileSheet` | `#1e2736` | Navy fallback — F17 dark remap may reuse denser fills, not this as light default |
| `profileSheetGlass` | `rgba(30, 39, 54, 0.94)` | Deprecated default |
| `hill.*` | curve geometry | Optional; F22 may drop `HillCap` composition |

### F17 dark mode (after F22)

When appearance = dark, remap mobile surfaces to **dark frosted glass** (deep teal-ink ambient + translucent dark panels) — **same components**, not a return to Netflix hill marketing chrome. Persist preference locally.
