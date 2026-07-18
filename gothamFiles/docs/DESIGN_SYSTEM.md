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
| H1 | `--text-2xl` | semibold | Admin page title |
| H2 | `--text-xl` | semibold | Section title |
| H3 | `--text-lg` | medium | Card title |
| Body | `--text-base` | normal | Default copy |
| Small | `--text-sm` | normal | Table cells, meta |
| Caption | `--text-xs` | normal | Timestamps, badges |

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
| **DataTable** | sortable, paginated (admin) | Roster, fees ledger |
| **AuthLayout** | centered card (web); stack screen (mobile) | F2 — logo + school name + form; no AppShell chrome |
| **AppShell** | admin-sidebar, mobile-tabs | Layout wrappers |
| **ChildSwitcher** | chip + sheet | F5 — search in sheet |
| **ModeSwitcher** | banner + modal | F3 |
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
| Admin web | DataTable density, keyboard nav in tables |
| Mobile RN | Bottom tabs, safe area, pull-to-refresh on feeds |
| Bilingual | Same tokens; copy from `packages/i18n` — no hardcoded strings in components |

## 10. Screen shells (PRD mapping preview)

| Route | Platform | Shell | Feature |
|-------|----------|-------|---------|
| `/login` | Admin web | AuthLayout centered card | F2 |
| `/forgot-password` | Admin web | AuthLayout | F2 |
| `/reset-password` | Admin web | AuthLayout | F2 |
| `/admin/*` | Admin web | AppShell admin-sidebar | F4+ |
| `/login` … AuthStack | Mobile | RN stack | F2 |
| `/mode` | Mobile | Full-screen ModeSelect | F3 |
| `/parent/*` | Mobile | AppShell mobile-tabs + ChildSwitcher | F5+ |
| `/teacher/*` | Mobile | AppShell mobile-tabs (teacher set) | F6+ |

### F2 — Auth & sessions (sub-step 0)

| Screen | Route | Platform | Components | AC |
|--------|-------|----------|------------|----|
| Login | `/login` | Admin web | AuthLayout, Input×2, Button primary + ghost, ErrorState | 1–2, 5 |
| Forgot password | `/forgot-password` | Admin web | AuthLayout, Input, Button, Toast, ErrorState | 4, 8 |
| Reset password | `/reset-password?token=` | Admin web | AuthLayout, Input×2, Button, ErrorState | 4, 8 |
| Logout | AppShell TopBar | Admin web | Button ghost/destructive → POST logout | 3, 7 |
| Mobile AuthStack | Login → Forgot → Reset | Mobile | same primitives (RN), secure storage for session | 1–6 |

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

**UX shape:** Admin roster is a four-screen CRUD shell under existing AppShell — no new layout primitives. Student create is a single transactional form: student fields + mandatory PrimaryGuardian selector (existing contact or inline create). Freeze/revoke states use `warning-muted` Badge + ConfirmDialog with plain-language DPDP copy (EN/ML via i18n). DataTable density per §9 admin rules; destructive actions always confirm.

Tone: calm institutional trust — school name + logo as brand anchor; no marketing hero; bilingual EN/ML copy from `packages/i18n`.
