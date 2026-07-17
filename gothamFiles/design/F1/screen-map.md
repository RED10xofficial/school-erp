# F1 — Screen map (sub-step 0)

> PRD screens → routes + DESIGN_SYSTEM components. React-first — no HTML mockups.

## Admin web (`apps/admin`)

| PRD screen | Route | Layout | Components | Tokens / i18n | AC |
|------------|-------|--------|------------|---------------|-----|
| admin shell | `/` | `AppShell` variant `admin-sidebar` (sidebar stub only) | `Card`, `Button` (locale toggle), wordmark text | `bg-surface`, `text-text`, keys `app.name`, `foundation.ready` | 1, 3 |

**Structure:**
```
AppShell
├── TopBar (logo + locale Button)
├── Sidebar stub (empty nav — ponytail: F2+ routes)
└── Main
    └── Card → foundation.ready string (i18n)
```

## Mobile (`apps/mobile`)

| PRD screen | Route | Layout | Components | Tokens / i18n | AC |
|------------|-------|--------|------------|---------------|-----|
| mobile shell | App root (`/`) | SafeAreaView + header | `Card`, `Text` (i18n sample) | same keys; device locale default | 1, 3 |

**Structure:**
```
SafeAreaView
├── Header (app.name)
└── Card → foundation.ready
{/* ponytail: BottomTab at F5 */}
```

## API (`apps/api`)

| PRD screen | Path | UI | AC |
|------------|------|-----|-----|
| api health | `GET /v1/health` | none | 2, 5 |

Response: `{ status, db, uptime_s }` — 200 healthy, 503 when D1 unreachable.

## Shared i18n (`packages/i18n`)

| Key | EN | ML |
|-----|----|----|
| `app.name` | ClassSync | ClassSync |
| `foundation.ready` | Foundation ready | അടിസ്ഥാനം തയ്യാർ |

## Out of scope (F1)

- Auth routes, sidebar nav items, bottom tabs, product modules
- shadcn full install — minimal Button/Card stubs only
