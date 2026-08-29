# ClassSync — Architecture

> Modular monolith · single-school · Cloudflare edge · DPDP-strict

## 1. Architecture pattern

**Modular monolith** on Cloudflare Workers (Hono). One deployable API with domain modules (roster, attendance, chat, fees, …) sharing D1/KV/R2 bindings. Single-school deploy — one school per install; simpler ops for one Kerala school.

## 2. Folder structure

```
school-erp/
├── apps/
│   ├── api/                 # Hono on Cloudflare Workers
│   │   ├── src/
│   │   │   ├── index.ts     # app entry, route mount
│   │   │   ├── middleware/  # auth, rbac, mode, rate-limit, i18n
│   │   │   └── modules/     # auth, roster, attendance, chat, fees, bus, ai, …
│   │   ├── wrangler.jsonc
│   │   └── package.json
│   ├── admin/               # React (Vite) admin web
│   │   ├── src/
│   │   │   ├── routes/
│   │   │   ├── components/
│   │   │   └── i18n/
│   │   └── package.json
│   └── mobile/              # React Native (Expo)
│       ├── src/
│       └── package.json
├── packages/
│   ├── db/                  # Drizzle schema + migrations (D1)
│   ├── shared/              # types, constants, validation (Zod)
│   └── i18n/                # EN + ML translation keys
├── tests/
│   └── load/                # k6 smoke (staging gate)
├── gothamFiles/docs/
└── project-status.yml
```

## 3. Frontend

| Client | Stack | Routing | State |
|--------|-------|---------|-------|
| **Admin web** | React 19 + Vite + Tailwind v4 | React Router v7 | TanStack Query (server); React context for auth (Admin session only) |
| **Mobile** | React Native (Expo) | React Navigation | TanStack Query; secure storage for session token |

**i18n:** `i18next` + `react-i18next` in both clients. Shared keys in `packages/i18n/locales/{en,ml}/`. Locale persisted per user (`users.preferred_locale`). Admin and mobile detect device locale on first launch; user may override in settings. No URL locale prefix (mobile has no paths); admin uses optional `?lang=` for share links only — default from user preference.

## 4. Backend

**Framework:** Hono on Cloudflare Workers.

**Route groupings** (all prefixed `/v1`):

| Module | Prefix | Consumers |
|--------|--------|-----------|
| health | `/v1/health` | public |
| auth | `/v1/auth/*` | all |
| me / mode | `/v1/me`, `/v1/mode` | authenticated |
| roster | `/v1/admin/roster/*` | Admin |
| attendance | `/v1/attendance/*` | ClassTeacher, Admin, LinkedContact (read) |
| chat | `/v1/chat/*` | Teacher, LinkedContact |
| announcements | `/v1/announcements/*` | Admin, ClassTeacher, LinkedContact |
| calendar | `/v1/calendar/*` | Admin, Teacher, LinkedContact |
| leave | `/v1/leave/*` | LinkedContact, ClassTeacher, Admin |
| fees | `/v1/fees/*` | Admin, LinkedContact |
| bus | `/v1/bus/*` | Admin, LinkedContact |
| marks | `/v1/marks/*` | Teacher, LinkedContact, Admin |
| services | `/v1/services/*` | Admin, LinkedContact |
| ai | `/v1/ai/*` | LinkedContact (invoke), Admin (consent audit) |
| webhooks | `/v1/webhooks/razorpay` | Razorpay (signed) |

**Auth middleware chain:** `sessionAuth` → `requireCapability` → `requireMode` (Teacher | LinkedContact | Admin) → `requireStudentScope` (when `:studentId` present) → handler.

**DPDP guards:** `checkPrimaryGuardianConsent`, `checkNotFrozen`, `checkAiConsent` applied per module.

## 5. Database

**Tool:** Cloudflare D1 (SQLite) via Drizzle ORM. Schemas in `packages/db`.

**Connection model (Workers / D1):** No traditional TCP pool. Each request uses the Worker's D1 binding (`env.DB.prepare()`). Documented limits instead of pool config:

| Setting | Value | Notes |
|---------|-------|-------|
| D1 binding | `DB` | Single database per environment |
| Max statements per request | batch where possible | Avoid N+1 in list endpoints |
| Transaction scope | per mutation | PrimaryGuardian create, fee pay, attendance day submit |
| Read replicas | N/A v1 | D1 single primary |

**KV:** session store, rate-limit counters, idempotency keys (webhooks).

**R2:** marks/report file attachments (F9); presigned upload via Worker.

## 6. Hosting

| Surface | Host |
|---------|------|
| API | Cloudflare Workers (`wrangler deploy`) |
| Admin web | Cloudflare Pages (static + SPA fallback) |
| Mobile | Expo EAS Build → Play Store / App Store |
| D1 / KV / R2 | Cloudflare bindings per environment |

Environments: `dev` (local wrangler + miniflare), `staging`, `production` — separate Worker + D1 per env.

## 7. Local dev

```bash
# from repo root (after F1 scaffold)
pnpm install
pnpm --filter @classsync/db migrate:local   # D1 local migrations
pnpm --filter @classsync/api dev            # wrangler dev :8787
pnpm --filter @classsync/admin dev          # Vite :5173
pnpm --filter @classsync/mobile start       # Expo
```

Admin proxies `/v1` → `http://localhost:8787` in dev.

## 8. Environment variables

Validated at Worker boot via Zod (`apps/api/src/env.ts`). Missing required var → throw before serving.

### API (Worker secrets / wrangler vars)

| Var | Required | Description |
|-----|----------|-------------|
| `ENVIRONMENT` | Y | `dev` \| `staging` \| `production` |
| `SESSION_SECRET` | Y | HMAC for session tokens |
| `PASSWORD_PEPPER` | Y | Extra hash pepper |
| `RAZORPAY_KEY_ID` | staging+ | Razorpay (F14) |
| `RAZORPAY_KEY_SECRET` | staging+ | Razorpay |
| `RAZORPAY_WEBHOOK_SECRET` | staging+ | Webhook HMAC |
| `AI_PROVIDER_API_KEY` | M4 | External AI (F16) |
| `AI_PROVIDER_BASE_URL` | M4 | Provider endpoint |
| `SENTRY_DSN` | staging+ | Error capture |

Bindings (not env vars): `DB`, `KV`, `R2`, `ASSETS` — declared in `wrangler.jsonc`.

### Admin (build-time)

| Var | Required | Description |
|-----|----------|-------------|
| `VITE_API_BASE_URL` | Y | e.g. `https://api.classsync.example/v1` |

### Mobile (Expo)

| Var | Required | Description |
|-----|----------|-------------|
| `EXPO_PUBLIC_API_BASE_URL` | Y | API base including `/v1` |

## 9. API conventions

### Versioning

Path prefix **`/v1/`** on all routes except health. Breaking changes → `/v2/`.

### Error response shape

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": [{ "field": "email", "issue": "invalid" }]
  }
}
```

HTTP status maps: 400 validation, 401 unauthenticated, 403 forbidden (RBAC/freeze/mode), 404 not found, 409 conflict, 422 business rule, 429 rate limit, 500 internal.

OpenAPI: all error responses `$ref: '#/components/schemas/Error'`.

### Pagination

**Cursor-based** (project-wide):

| Param | Type | Default | Max |
|-------|------|---------|-----|
| `limit` | int | 20 | 100 |
| `after` | string (opaque cursor) | — | — |

Response:

```json
{ "data": [], "next_cursor": "eyJ..." }
```

Used for: students, contacts, chat messages, attendance history, announcements, fee ledger, audit logs.

Single-item lookups (`GET /students/:id`) and small bounded admin enums — no pagination.

### Idempotency

Payment create and webhook handlers require `Idempotency-Key` header or Razorpay event id dedupe in KV.

## 10. Graceful shutdown

**Skipped.** Cloudflare Workers are ephemeral — no SIGTERM lifecycle. In-flight requests complete within isolate limits; D1 writes use short transactions.

## PRD → route / screen map

| Feature | API module | Admin screens | Mobile screens |
|---------|------------|---------------|----------------|
| F1 | health | `/` shell | App shell |
| F2 | auth | `/login`, `/forgot-password` | AuthStack |
| F3 | me, mode | `/mode` | ModeSelect |
| F4 | roster | `/admin/students`, `/admin/contacts`, `/admin/classes`, `/admin/assignments` | — |
| F5 | me, dashboard | — | ChildSwitcher, Dashboard |
| F6 | attendance | `/teacher/attendance` | Parent attendance |
| F7 | chat | `/teacher/chat`, `/parent/chat` | Chat list/thread |
| F8 | announcements | `/teacher/announce` | Announce feed |
| F9 | marks | `/teacher/marks` | Marks view |
| F10 | announcements | `/admin/announcements` | Announce feed |
| F11 | leave | `/admin/leave`, `/teacher/leave`, `/parent/leave` | Leave |
| F12 | calendar | `/admin/calendar`, `/teacher/calendar` | Calendar |
| F13 | services | `/admin/services`, `/parent/services` | Services |
| F14 | fees | `/admin/fees`, `/parent/fees` | Fees |
| F15 | bus | `/admin/bus`, `/parent/bus` | Bus |
| F16 | ai | `/admin/ai-consent` | `/parent/ai` |
| F24 | copilot | `/admin/copilot`, `/admin/copilot/inbox` | — |

## Feature architecture registry

School-scale (≤2 000 users, ~100–200 concurrent). Query-time fan-out and REST poll — no Redis, Kafka, WS gateway, or job-queue tier in v1. Justification: single-school NFR capacity is far below the sync-DB flood threshold (>20 msg/s or mass push). Cloudflare Workers here are the request runtime (ADR-001), not a background worker fleet.

| F-id | Class | Peak load | Write path | Read path | ADR | Load test |
|------|-------|-----------|------------|-----------|-----|-----------|
| F2 | crud | ~100 concurrent logins | KV session put + D1 user/password verify | REST `/v1/me` + cookie/bearer | ADR-001 | — |
| F3 | crud | mode switch per session | KV session mode update | REST mode + capability checks | ADR-001 | — |
| F4 | crud | roster CRUD | KV/D1 roster records | REST admin list/search | ADR-001 | — |
| F5 | crud | child switcher | active-child context on session | REST linked students + dashboard shell | ADR-001 | — |
| F6 | fan-out | one class/period (~40×2 contacts) | attendance day persist + in-app re-notify signal (no push provider) | REST parent attendance summary poll | ADR-001 | — |
| F7 | realtime | ~100 concurrent; ~5 msg/s | KV chat message put (ceiling until D1) | REST thread list/messages poll | ADR-001 | — |
| F8 | fan-out | class/division LinkedContacts | KV announcement put + class list; query-time audience | REST teacher history + parent feed poll | ADR-001 | — |
| F9 | crud | marks publish | D1/KV marks draft→publish | REST published marks poll | ADR-001 | — |
| F10 | fan-out | ≤2000 LinkedContacts school-wide | KV/D1 announcement put; audience resolve at read (not per-recipient insert) | REST admin list + parent feed/inbox poll | ADR-001 | — |
| F23 | fan-out | group ≤ school roster (~2000) | stored membership ids → F10 announce put; student-only or teacher-only per send (no dual fan-out v1) | REST reuse F10 parent/teacher feed | ADR-001 | — |
| F11 | crud | leave apply/approve | leave record + attendance sync | REST leave list | ADR-001 | — |
| F12 | crud | calendar events | calendar record put | REST calendar poll | ADR-001 | — |
| F13 | crud | service opt-in | service + waitlist records | REST services poll | ADR-001 | — |
| F14 | crud | fee pay | D1 payment + Razorpay webhook KV idempotency | REST fee status poll | ADR-001 | — |
| F15 | crud | bus roster/request | bus enrolment + request records | REST bus status poll | ADR-001 | — |
| F16 | crud | AI invoke (low QPS) | scrubbed provider call + local metadata | REST AI history | ADR-001 | — |
| F24 | crud | copilot invoke + proposal approve (low QPS) | on-device intent client-side; server proposal store + tool routes; optional scrubbed copy provider | REST copilot thread + inbox | ADR-001 | — |
| F17 | crud | theme pref | user preference put | REST/local theme read | ADR-001 | — |
| F18 | crud | home compose | no dedicated write path — reads F6/F19/F20/F21 | REST home briefing compose | ADR-001 | — |
| F19 | crud | calendar month view | none (reads F6/F11) | REST month attendance poll | ADR-001 | — |
| F20 | fan-out | exam catalog + ad-hoc Marks announce | defined-exam CRUD + marks publish; auto Marks announce record | REST exam/marks + F21 inbox | ADR-001 | — |
| F21 | fan-out | inbox read of F8/F10/F20 | none (writes owned by F8/F10/F20) | REST paginated inbox + search/chips | ADR-001 | — |
| F25 | fan-out | segment query + F10 publish | F14 overdue query → snapshot student ids on announcement row | parent feed unchanged; admin preview counts | ADR-001 | — |

## Flags / notes

- **Cross-module DB:** All modules share one D1 schema — acceptable for modular monolith; no cross-module raw SQL without going through shared repositories.
- **Entities without FEATURE_LIST backing:** none planned.
- **NFR alignment:** p95 < 400 ms (edge), LCP < 2.5 s admin, 99.5% uptime — see OBSERVABILITY.md SLOs.
