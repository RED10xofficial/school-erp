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
│ Header: child chip  │  ← persistent after F5 select
├─────────────────────┤
│                     │
│   Screen content    │
│                     │
├─────────────────────┤
│ BottomTab: Home ·   │
│ Chat · Fees · More  │
└─────────────────────┘
```

### Mobile — Teacher mode

- Same shell; tabs: **Classes · Chat · Announce · Profile**.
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
| **AppearanceSwitcher** | light / dark control | **Mobile app** — F17; persist preference |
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

Hill glass, hero titles, and tactile glass **must not** be copied into `apps/admin`. Admin auth stays **AuthLayout** + flat tokens (§11).

| Component | Variants | Notes |
|-----------|----------|-------|
| **AuthHeroLayout** | hill hero + sheet | F2 welcome / login / forgot / reset |
| **HillHeroTitles** | brand + large title | Welcome, auth, child switcher |
| **HillCap** | upward arc for sheets | Auth, welcome, ParentSwitch |
| **AuthField / AuthPasswordField** | labeled inset fields on dark glass | F2 mobile |
| **GlassSurface / GlassPressable / GlassPrimaryButton** | liquid glass + tactile press | Chrome, panels, CTAs |
| **GlassPanel / GlassChromeBar / GlassShellFrame** | dashboard shell | Parent/teacher tabs |
| **ChildSwitcher** (`ParentSwitchScreen`) | hill sheet + browse search | F5 — gate 2×2; search when N>3 |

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
| Mobile RN (`apps/mobile`) | Hill glass, `HillHeroTitles`, tactile liquid glass — **DESIGN.md mobile section + §12**; F17 light/dark |
| Bilingual | Same tokens; copy from `packages/i18n` — no hardcoded strings in components |

## 10. Screen shells (PRD mapping preview)

**Platform column is authoritative:** rows marked **Mobile** use `apps/mobile` hill/glass UI; **Admin web** rows use `apps/admin` light AuthLayout / AppShell only.

| Route | Platform | Shell | Feature |
|-------|----------|-------|---------|
| `/login` | Admin web | AuthLayout centered card | F2 |
| `/forgot-password` | Admin web | AuthLayout | F2 |
| `/reset-password` | Admin web | AuthLayout | F2 |
| `/admin/*` | Admin web | AppShell admin-sidebar | F4+ |
| `/login` … AuthStack | Mobile | `AuthHeroLayout` — hero + `HillHeroTitles` + curved dark glass sheet | F2 |
| `/welcome` | Mobile | Same hill titles pattern; sheet = subtitle + CTA | F2 |
| `/mode` | Mobile | Full-screen ModeSelect on dark ambient | F3 |
| `/parent/*` | Mobile | Dark ambient + glass tabs + ChildSwitcher / dashboard | F5+ |
| `/teacher/*` | Mobile | Same dark ambient shell (teacher tab set) | F6+ |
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

## 12. Mobile RN only — implementation rules (`apps/mobile`)

> **Admin web:** §11 only — do not import mobile glass/hill components into admin.
> Source of truth: `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/components/{Hill*,Glass*,Auth*}`.

### Component layers

| Layer | Path | Use |
|-------|------|-----|
| Tokens | `theme/tokens.ts` | Colors, `hill`, `glass`, spacing, type — no hex in screens |
| Hill | `HillCap`, `HillHeroTitles` | Shared curve + brand/title on welcome, auth, switcher |
| Auth shell | `AuthHeroLayout`, `AuthField`, `AuthPasswordField` | Login / forgot / reset |
| Glass | `GlassSurface`, `GlassPressable`, `GlassPrimaryButton`, `GlassPanel`, `GlassChromeBar` | Tactile liquid glass chrome |
| Switcher | `ParentSwitchScreen` (+ SwitchHero) | Same titles language as auth |

### Patterns

- Hero copy: `HillHeroTitles` only — scrim + text shadow; no title chips.
- Short auth forms: vertically balance inside the hill sheet (`AuthHeroLayout` sheet body).
- Fields: visible label + placeholder; `glass.fieldFill` / `fieldBorder` / `fieldPlaceholder`.
- Press: `GlassPressable` / primary button scale+opacity; optional light haptic on primary.
- Tokens first: new visual need → `DESIGN-TOKENS.md` + `tokens.ts`, then use.

### Anti-patterns (mobile)

- [ ] Opaque title chips on hill heroes
- [ ] Divergent welcome vs login vs switcher headings
- [ ] Hardcoded rgba/hex in screens (use tokens)
- [ ] Light mint glass wash on dark shell (unless F17 light)
- [ ] Curve fill opacity differing from sheet body
