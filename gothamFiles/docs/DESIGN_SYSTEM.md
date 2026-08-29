# ClassSync — Design System

> Tone: *Calm, trustworthy school companion — warm enough for families, precise enough for staff.*
> Tokens: `DESIGN-TOKENS.md` · Brief: `DESIGN.md` · WCAG **AA**

## 1. Layout

### Admin web (React)

```
┌─────────────────────────────────────────────┐
│ TopBar: logo · school name · user · logout  │
├──────────┬──────────────────────────────────┤
│ Sidebar  │ Main content                     │
│ (nav by  │ · page title (text-xl)           │
│  role)   │ · breadcrumbs (admin only)       │
│          │ · content area (max-w-wide)      │
└──────────┴──────────────────────────────────┘
```

- **Sidebar width:** token `--spacing-section` × 5 (240px semantic — use `w-sidebar` custom utility at F1).
- **Main padding:** `--spacing-lg` mobile breakpoint; `--spacing-xl` desktop.
- Collapse sidebar to icons below `md` breakpoint.

### Mobile — LinkedContact mode

```
┌─────────────────────┐
│ Frosted chrome:     │  ← child chip + brand
│ child context       │
├─────────────────────┤
│ Warm ambient +      │
│ liquid-glass panels │
│ (home briefing)     │
├─────────────────────┤
│ Frosted tab dock:   │
│ Home · Chat · …     │
└─────────────────────┘
```

### Mobile — Teacher mode

- Same light liquid-glass shell; tabs: **Classes · Chat · Announce · Profile**.
- **Mode switch** always reachable from header (not buried in settings).

### Mode switch (F3)

- Full-screen **ModeSelect** after login when user has Teacher + LinkedContact.
- Banner in wrong mode: `warning-muted` background + explicit *Switch to Parent view* CTA.

## 2. Typography scale

| Level | Token | Weight | Use |
|-------|-------|--------|-----|
| H1 | `--text-xl` | semibold | Admin page title (`PageHeader`) |
| H2 | `--text-lg` | medium | SidePanel / dialog title |
| H3 | `--text-base` | medium | Subsection, class group label |
| Body | `--text-base` | normal | Default copy |
| Table header | `--text-sm` | **medium** | Column headers (`TableHeadCell`) — not semibold |
| Small | `--text-sm` | normal | Table cells, meta |
| Caption | `--text-xs` | normal / medium | Timestamps, badges, nav group labels |
| Mono data | `--font-mono` + `tabular-nums` | normal | Admission numbers, codes |

Malayalam blocks: apply `--leading-relaxed`; never truncate consent or error copy.

## 3. Color roles (semantic)

Use Tailwind semantic utilities only: `bg-primary`, `text-muted-foreground`, `bg-surface`, `border-border`, `text-error`, `bg-warning-muted`, `bg-blocked-muted`.

| Role | Token pair | When |
|------|------------|------|
| Primary action | `primary` / `primary-foreground` | Pay fee, submit attendance, send message |
| Secondary | `secondary` / `secondary-foreground` | Cancel, back, filter |
| Destructive | `error` on `error-muted` | Delete link, revoke (admin confirm) |
| Success | `success` on `success-muted` | Paid, approved leave |
| Warning | `warning` on `warning-muted` | Pending consent, draft marks |
| Blocked | `blocked` on `blocked-muted` | DPDP freeze — full-width banner |
| Muted | `muted-foreground` on `surface` | Helper text |

## 4. Spacing

- **Form fields:** vertical gap `--spacing-md`; label to input `--spacing-sm`.
- **Card grid:** gap `--spacing-md` (mobile), `--spacing-lg` (admin).
- **List items:** min height `--spacing-touch` on mobile rows.
- **Section breaks:** `--spacing-section` between major admin blocks.

## 5. Component catalogue

| Component | Variants | Notes |
|-----------|----------|-------|
| **Button** | primary, secondary, ghost, destructive; sizes sm/md/lg | lg on mobile primary actions |
| **Input** | default, error; with label + hint | Phone/email for F2 |
| **Select** | default, searchable (child switcher) | Search when N children large (F5) |
| **Checkbox / Switch** | consent flows (DPDP, AI) | Explicit label + link to notice |
| **Card** | default, interactive | Dashboard tiles |
| **Badge** | success, warning, error, neutral | Attendance status, fee status |
| **DataTable** | `TableHead`, `TableHeadCell`, skeleton + empty rows | Roster, attendance — see §11 |
| **PageLayout** | `PageHeader`, `PageSurface`, `PageEmpty` | All admin list pages |
| **SidePanel** | right drawer (`motion-panel`) | Create/edit forms — prefer over centered modal for long forms |
| **Modal** | centered dialog (`motion-dialog`) | Short confirms only |
| **FieldSelect** | labeled `Select` wrapper | Class, division, status filters |
| **DatePickerField** | labeled popover calendar | Date filters (attendance) |
| **AuthLayout** | hero + form panel (web) | **Admin web** — F2; no AppShell chrome |
| **AppShell** | admin-sidebar, mobile drawer `< lg` | Admin web responsive shell |
| **ModeSwitcher** | banner + modal | F3 |
| **AppearanceSwitcher** | light / dark control | **Mobile app** — F17; default light liquid-glass after F22 |
| **EmptyState** | icon + title + action | No messages, no fees |
| **LoadingState** | skeleton cards / spinner | TanStack Query pending |
| **ErrorState** | error message + retry | Network fail |
| **Toast** | success, error, info | Payment confirm, notify |
| **Dialog** | confirm destructive | Revoke link, override attendance |
| **Banner** | blocked, warning, info | Freeze, consent required |
| **ChatBubble** | sent, received, system | F7 — plain text v1 |
| **FeeRow** | due, paid, overdue | F14 |
| **ConsentBlock** | processing, ai | PrimaryGuardian flows |

Base primitives: **shadcn/ui** styled with tokens above — no default theme unmodified.

### 5.1 Mobile-only components (`apps/mobile` — not admin web)

Liquid-glass, brand titles, and tactile press **must not** be copied into `apps/admin`. Admin auth stays **AuthLayout** + flat tokens (§11). **§12 is the implementation rule card** for every mobile screen.

| Component | Variants | Notes |
|-----------|----------|-------|
| **ClassSyncMark** | badge + wordmark ± tagline / compact | Splash, auth, child-select — i18n ClassSync only |
| **GlassSurface / GlassPressable / GlassPrimaryButton / GlassPanel** | panel · chrome · field · chip | Shared kit — iOS/Android fills live inside these |
| **GlassChromeBar / GlassShellFrame** + tab bars | floating glass dock | Parent + teacher shells |
| **MobileAmbientBackground / LiquidGlassSplashBase** | cream atmosphere | Auth + splash; not admin |
| **AuthField / AuthPasswordField** | labeled inset glass fields | Leading icon; 44pt eye |
| **ChildSelectCarousel + ChildAvatarTile** | 3-up + selected glow | Select then Continue; browse/search when many |
| **SplashScreen / LoginScreen / ParentHome** | reference screens (rev 3) | Direction lock — propagate with same kit |

## 6. Patterns

### Forms
- Single column on mobile; two-column only on admin `lg+`.
- Submit button full-width mobile; right-aligned admin.
- Inline validation on blur; error text `text-error` `--text-sm`.

### Empty state
- Lucide icon 32px, `text-muted-foreground`.
- Title H3; one-line action if AC allows next step.

### Loading
- Prefer skeleton over spinner for dashboard/chat lists.
- Block double-submit on pay/attendance submit.

### Error
- User-facing: plain language EN/ML — no stack traces.
- **`ErrorState`:** `border border-error/40 bg-error-muted text-error`, optional `onRetry` → `common.retry`.
- **Success inline:** same shape as error — `border border-success/40 bg-success-muted text-success`, `role="status"`, `aria-live="polite"`.
- DPDP freeze: `Banner` variant `blocked` — *Access paused until school updates guardian consent.*

### Lists (cursor pagination)
- Mobile: infinite scroll with `next_cursor`.
- Admin: table + load more footer.

## 7. Icons

Lucide — 20px inline, 24px nav. Names: `User`, `MessageSquare`, `Calendar`, `Bus`, `CreditCard`, `AlertTriangle`, `Shield`, `Users`, `CheckCircle`.

## 8. Accessibility

- WCAG **AA** (NFR).
- Focus: 2px `focus-ring` offset on all interactive elements.
- Touch targets: min `--spacing-touch` on mobile.
- Contrast table: see `DESIGN-TOKENS.md` § WCAG AA contrast validation — all pairs PASS.
- Language: `lang` attribute per locale; announce mode switch to screen readers.

## 9. Client-specific notes

| Client | Adaptation |
|--------|------------|
| Admin web | DataTable density, keyboard nav — **light flat UI only** (§11) |
| Mobile RN (`apps/mobile`) | Light liquid-glass rev 3 — **§12 on every screen**; F17 dark remaps same kit |
| Bilingual | Same tokens; copy from `packages/i18n` — no hardcoded strings in components |

## 10. Screen shells (PRD mapping preview)

**Platform column is authoritative:** rows marked **Mobile** use `apps/mobile` liquid-glass UI (F22); **Admin web** rows use `apps/admin` light AuthLayout / AppShell only.

| Route | Platform | Shell | Feature |
|-------|----------|-------|---------|
| `/login` | Admin web | AuthLayout centered card | F2 |
| `/forgot-password` | Admin web | AuthLayout | F2 |
| `/reset-password` | Admin web | AuthLayout | F2 |
| `/admin/*` | Admin web | AppShell admin-sidebar | F4+ |
| `/admin/announcements` | Admin web | AppShell + PageLayout list/compose | F10 |
| `/login` … AuthStack | Mobile | Frosted auth panel over warm ambient (F22) | F2, F22 |
| `/welcome` | Mobile | Same glass title pattern; CTA panel | F2, F22 |
| `/mode` | Mobile | Full-screen ModeSelect on light ambient | F3, F22 |
| `/parent/*` | Mobile | Light liquid-glass tabs + ChildSwitcher / home | F5+, F22 |
| `/teacher/*` | Mobile | Same light glass shell (teacher tab set) | F6+, F22 |
| Appearance | Mobile | More / settings — light ↔ dark | F17 |

### F2 — Auth & sessions (sub-step 0)

| Screen | Route | Platform | Components | AC |
|--------|-------|----------|------------|----|
| Login | `/login` | Admin web | AuthLayout, Input×2, Button primary + ghost, ErrorState | 1–2, 5 |
| Forgot password | `/forgot-password` | Admin web | AuthLayout, Input, Button, Toast, ErrorState | 4, 8 |
| Reset password | `/reset-password?token=` | Admin web | AuthLayout, Input×2, Button, ErrorState | 4, 8 |
| Logout | AppShell TopBar | Admin web | Button ghost/destructive → POST logout | 3, 7 |
| Welcome | AuthFlow welcome | Mobile | HillHeroTitles, HillCap, primary CTA | — |
| Mobile AuthStack | Login → Forgot → Reset | Mobile | AuthHeroLayout, AuthField, AuthPasswordField, GlassPrimaryButton, secure session | 1–6 |
| Child switcher | ParentSwitch | Mobile | SwitchHero + HillHeroTitles + HillCap sheet (same heading language as auth) | F5 |

### F3 — RBAC & dual-role mode (sub-step 0)

| Screen | Route | Platform | Components | AC |
|--------|-------|----------|------------|----|
| Mode select | `/mode` | Mobile | Full screen, Button×2 (Teacher / Parent), ErrorState | 4–6 |
| Deep link block | guarded routes | Mobile | AppShell banner (warning-muted), Button (Switch Mode) | 7–8 |

### F4 — Admin roster & linkage (sub-step 0)

| Screen | Route | Platform | Components | AC |
|--------|-------|----------|------------|----|
| Students roster | `/admin/students` | Admin web | AppShell admin-sidebar, DataTable, Form modal (student + PrimaryGuardian inline), Badge, ConfirmDialog, ErrorState, Toast | 2–3, 6, 10 |
| Contacts & accounts | `/admin/contacts` | Admin web | AppShell, DataTable (tabbed Teachers / LinkedContacts), Form modal, StudentLink panel, ConfirmDialog, ErrorState | 1, 5, 7–9 |
| Classes & subjects | `/admin/classes` | Admin web | AppShell, DataTable (class → division tree), Form modal, ErrorState | 4 |
| Staff assignments | `/admin/assignments` | Admin web | AppShell, DataTable, Form modal (ClassTeacher + TeachingAssignment), ErrorState | 4 |
| Daily attendance | `/admin/attendance` | Admin web | AppShell, PageLayout, DataTable, FieldSelect, DatePickerField, SidePanel filters, Badge, ErrorState | F6 |
| Subject chat list | `/parent/chat` · `/teacher/chat` | Mobile | ChatThreadRow, EmptyState, LoadingState, ErrorState, ChildSwitcherChip (parent) | F7 |
| Subject chat thread | `/chat/:threadId` | Mobile | MessageBubble, ComposerBar, Banner, ErrorState | F7 |

**UX shape:** Admin roster is a four-screen CRUD shell under existing AppShell — no new layout primitives. Student create is a single transactional form: student fields + mandatory PrimaryGuardian selector (existing contact or inline create). Freeze/revoke states use `warning-muted` Badge + ConfirmDialog with plain-language DPDP copy (EN/ML via i18n). DataTable density per §9 admin rules; destructive actions always confirm.

Tone: calm institutional trust — school name + logo as brand anchor; no marketing hero; bilingual EN/ML copy from `packages/i18n`.

### F10 — Admin announcements (sub-step 0)

| Screen | Route | Platform | Components | AC |
|--------|-------|----------|------------|----|
| Admin announce list + compose | `/admin/announcements` | Admin web | AppShell, PageLayout, DataTable, SidePanel (title/body + audience FieldSelect + class/division/student pickers), Badge (skipped), Toast, ErrorState | 1, 3–4, 6–7 |
| Admin correction | same route · SidePanel | Admin web | Follow-up create linked to original; no silent rewrite | 7 |
| Parent announce feed | `/parent/announcements` | Mobile | F8 `ParentAnnouncementsScreen` (F21 inbox later) | 2, 5 |

**UX shape:** Admin notice board under existing AppShell — no new layout primitives. Audience is a single FieldSelect plus scoped pickers (not a free-text blast). Post-send Toast shows delivered + skipped (frozen). Correction is a new announcement row linked to the original. Parent read reuses F8 feed; F21 owns search/chips.

Screen map: `gothamFiles/design/F10/screen-map.md`.

### F13 — Extra services opt-in (sub-step 0)

| Screen | Route | Platform | Components | AC |
|--------|-------|----------|------------|----|
| Admin services list + create/edit | `/admin/services` | Admin web | AppShell, PageLayout, DataTable, SidePanel (title, description, capacity, status), Badge (open/closed/full), ConfirmDialog, Toast, ErrorState | 1, 4, 8 |
| Admin waitlist promote | same route · row action | Admin web | SidePanel or inline action — promote next waitlisted child | 8 |
| Parent services browse + opt-in | `/parent/services` | Mobile | ChildSwitcherChip, glass service cards, seats/waitlist Badge, GlassPrimaryButton, Banner (frozen), Toast, EmptyState, ErrorState | 2–3, 5–7 |

**UX shape:** Admin CRUD under existing AppShell — capacity shown as enrolled/waitlist counts in DataTable. Parent cards show seats left or waitlist position; frozen child shows blocked Banner (DPDP). Last-seat race resolves server-side — UI shows waitlist or 409 toast, never double enrolment.

## 11. Admin web — implementation rules

> Source of truth in code: `apps/admin/src/index.css` (`@theme` + motion utilities), `apps/admin/src/components/`.
> New screens **must** reuse these layers — do not add parallel patterns.

### Component layers

| Layer | Path | Use |
|-------|------|-----|
| Primitives | `components/ui/*` | Radix/shadcn building blocks — styled with tokens only |
| Fields | `Input`, `PasswordInput`, `FieldSelect`, `DatePickerField` | All labeled form controls in routes |
| Layout | `PageLayout`, `PageHeader`, `PageSurface`, `DataTable` | Every `/admin/*` list page |
| Table | `TableHead`, `TableHeadCell`, `TableSkeletonRows`, `TableEmptyRow` | Inside every `DataTable` |
| Feedback | `ErrorState`, `Badge` | Errors + status chips |
| Overlays | `SidePanel` (drawer), `Modal` / `Dialog` (centered) | SidePanel for forms; Modal for short confirms |

Import `Button` from `@/components/ui/button` or `@/components/Button` (re-export). All copy via `useTranslation()` / `packages/i18n` — no hardcoded strings.

### Surfaces & borders

- **Form controls:** `border` (1px) on `border-border` — never `border-2`.
- **Elevated panels:** `border border-border bg-surface-elevated` — **no** paired `shadow-sm` + border (pick one).
- **Cards / `PageSurface`:** border only; shadows reserved for exceptional lift (not default admin chrome).
- **Table head:** `bg-surface-sunken`; row dividers come from `DataTable` (`[&_tbody_tr]:border-t`) — do not repeat `border-t` on each `<tr>`.

### Motion (state only)

- Durations: `--duration-fast` (150ms), `--duration-normal` (200ms), `--duration-panel` (300ms).
- Easing: `--ease-out-quart` only — no bounce/elastic.
- **Allowed:** overlay fade, drawer/sidebar slide, menu/select/popover opacity fade, color transitions on press/hover, **route content fade** (`motion-route` on pathname change in `AppShell` / `AuthLayout`).
- **Forbidden:** page-load choreography, decorative entrance animations on banners/lists, scale on dialogs/menus.
- Wire Radix surfaces with motion classes from `index.css`; every utility has a `prefers-reduced-motion` fallback.

### DataTable checklist

```tsx
<DataTable>
  <TableHead>
    <tr>
      <TableHeadCell>{t('…')}</TableHeadCell>
      {/* actions column: sr-only label inside TableHeadCell */}
    </tr>
  </TableHead>
  <tbody>
    {loading ? <TableSkeletonRows columns={n} /> : …}
    {empty ? <TableEmptyRow colSpan={n} message={…} onAction={…} /> : …}
  </tbody>
</DataTable>
```

- Column headers: always `TableHeadCell` (`text-sm font-medium`).
- Loading: skeleton rows — not spinners in table body.
- Errors above table: `<ErrorState message={…} onRetry={load} />`.

### Navigation & shell

- Sidebar nav groups: **sentence case** labels (`text-xs font-medium text-primary-foreground/65`) — no uppercase tracked eyebrows.
- Active nav item: `font-medium` + tinted background — not heavy semibold.
- Mobile `< lg`: hamburger → drawer + backdrop; Escape closes; body scroll locked while open.
- Skip link: `#main-content`, visible on focus, border not shadow.

### Accessibility (admin)

- Table headers: `scope="col"` via `TableHeadCell`.
- Icon-only controls: `aria-label` from i18n (see `.cursor/rules/icon-only-tooltip.mdc`).
- Combobox/search lists: `role="listbox"` / `role="option"`, keyboard navigation, `aria-activedescendant`.
- Focus: 2px `ring-ring` + offset on all interactives — never remove without replacement.

### Anti-patterns (admin)

- [ ] Raw `ui/input` in route forms (use `Input` wrapper)
- [ ] Inline `<thead>` / `<th className="font-semibold">` (use `TableHead` / `TableHeadCell`)
- [ ] `border-2` on inputs/selects
- [ ] `shadow-sm` on bordered cards, dialogs, or dropdowns
- [ ] Decorative motion (`animate-in`, slide-up on success toasts)
- [ ] Uppercase tracked section kickers in sidebar or page body
- [ ] Hardcoded colors or arbitrary Tailwind values (`bg-red-500`, `pt-[10px]`)

## 12. Mobile RN — one theme, both platforms (`apps/mobile`)

> **Admin web:** §11 only — never import `Glass*` / ambient / `ClassSyncMark` into admin.
> **SoT:** `apps/mobile/src/theme/tokens.ts` ↔ `DESIGN-TOKENS.md` § Mobile (rev 3). Screens use tokens + shared kit — no one-off hex.
> **Scope:** splash → auth → child-select → parent/teacher shells → every inherited screen on propagate. Same look on **iOS and Android**.

### 12.1 One theme (every mobile screen)

| Must | How |
|------|-----|
| Cream liquid-glass | `MobileAmbientBackground` / splash base + `glass.ambient*` |
| Frosted surfaces | `GlassSurface` / `GlassPanel` (blur + teal tint + white edge + shadow) |
| Primary actions | `GlassPrimaryButton` (CTA gradient `#10BCA0 → #38D9BC → #0EA88F`) |
| Press | `GlassPressable` + `theme/tactile.ts` |
| Brand | `ClassSyncMark` + i18n `app.name` — never ClassLink / sample school name |
| Type | IBM Plex Sans + Noto Sans Malayalam — not Inter-only |
| Ink | `primaryBrand` `#0A7F6B` wordmark/icons; `text` / `textMuted` on frost |
| Dock | Floating glass tab chrome — not opaque platform tab bars |
| New token | Write `DESIGN-TOKENS.md` + `tokens.ts` first, then use |

**Do not** invent Timetable / Homework / Fee as live product modules. Mock dock chrome stays chrome-only until those F-ids exist.

**F17 dark:** remap the **same** components (`glassDark`) — do not revive navy-hill marketing chrome as the light default.

### 12.2 Shared kit (reuse — do not fork per screen)

| Layer | Path |
|-------|------|
| Tokens / touch / radius | `theme/tokens.ts` |
| Tactile + Reduce Motion | `theme/tactile.ts` |
| Scroll vs floating chrome | `theme/glassInsets.ts` → `glassScrollInsets` |
| Glass | `GlassSurface`, `GlassPanel`, `GlassPressable`, `GlassPrimaryButton` |
| Shell | `ParentShell` / `TeacherShell` + `ParentTabBar` / `TeacherTabBar` |
| Child select | `ChildSelectCarousel`, `ChildAvatarTile`, browse/search when many |
| Auth fields | `AuthField`, `AuthPasswordField` |

If a screen needs a new frost variant, extend `GlassSurface` — do not copy `BlurView` into the screen.

### 12.3 iOS + Android — must follow

**Both platforms**

- Safe-area insets on every full screen (status bar / notch / home indicator). Content may scroll **under** glass chrome; use `glassScrollInsets` + `useSafeAreaInsets`.
- Touch targets **≥ 44×44** (`touch.min`) — dock pills, chevrons, show-password, list rows, icon-only buttons.
- Keyboard must not cover the primary CTA. iOS: `KeyboardAvoidingView` `behavior="padding"`. Android: keep window/soft-input from clipping submit; test with Gboard.
- WCAG **AA** on frost — teal on cream; white on CTA; status is icon **and** text (not color-only).
- **Reduce Motion:** skip press scale/opacity (`tactilePressStyle`); no bounce / parallax.
- Haptics are optional feedback — action must succeed if haptics unavailable (simulator / some Android).
- Malayalam: wrap CTAs; no fixed-width primary buttons.
- Placeholders and captions stay readable (do not use ultra-low opacity text).
- Body/label weight ≥ regular / medium — no ultra-thin weights.
- Light status bar on cream ambient (dark icons / default content).

**iOS**

- Blur via `GlassSurface` iOS branch (`BlurView` + `glass.blurTint` + token intensity).
- Chrome fill: `glass.chromeFill`.
- Large-title / system nav chrome: prefer in-app glass bars over opaque UINavigation defaults when inside ClassSync shells.

**Android**

- Chrome fill: `glass.chromeFillAndroid` (more opaque — OEM blur is weaker). `GlassSurface` already switches on `Platform.OS`.
- Android blur: higher intensity + `experimentalBlurMethod="dimezisBlurView"` inside `GlassSurface` — do not bypass.
- Do not rely on hairline-only borders or ghost placeholders (they vanish on some OEMs).
- Dev-only: emulator API host `10.0.2.2` — not a visual token.

### 12.4 Screen done checklist (sweep + new UI)

- [ ] Shared kit + tokens only (no hex in the screen)
- [ ] Safe area + 44pt targets
- [ ] Loading / empty / error on async surfaces
- [ ] Copy via `@classsync/i18n` (EN + ML)
- [ ] Keyboard does not cover submit
- [ ] Reduce Motion safe
- [ ] No ClassLink / sample school name / hollow fee-timetable modules
- [ ] Blur + type readable on **iOS and Android** (Expo Go both, or device + emulator)

### 12.5 Anti-patterns (mobile)

- [ ] Dark navy hill (`#1e2736`) as default light shell
- [ ] ClassLink / sample tagline / hardcoded school name
- [ ] Hardcoded rgba/hex in screens
- [ ] Flat white cards pretending to be glass (no blur / tint / edge / press)
- [ ] One-off `BlurView` that skips `GlassSurface` platform branches
- [ ] Nested blur-per-chip in a stats row (group into one glass card)
- [ ] Divergent splash vs welcome vs login vs switcher vs home language
- [ ] Porting the glass stack to admin web
