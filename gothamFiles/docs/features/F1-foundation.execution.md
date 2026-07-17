# F1 — Foundation / project scaffold — Execution packet

> Compact anchor for LEAN loops. PRD: `F1-foundation.md`.

## Mission

Monorepo scaffold: Hono API on Cloudflare Workers, React admin, Expo mobile, EN+ML i18n, CI smoke — no product routes.

## Done when

- [AC 1] `apps/mobile`, `apps/admin`, `apps/api` boot locally per DX_SETUP
- [AC 2] `wrangler.jsonc` declares D1, KV, R2 bindings
- [AC 3] EN + ML i18n keys render in admin (toggle) and mobile (device locale)
- [AC 4] CI runs lint + typecheck + build smoke
- [AC 5] Only `GET /v1/health` beyond shells — no product modules

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f1.yaml` |
| Backend | `apps/api/`, `packages/db/`, `packages/shared/` |
| Frontend | `apps/admin/`, `apps/mobile/` |
| i18n | `packages/i18n/` |
| Tests | `apps/api/src/**/*.test.ts`, root smoke scripts |

## Security touch

Public health only — auth deferred to F2.

## STOP WHEN

All AC tests green, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Product RBAC, roster, chat, fees, AI routes
- Hardcoded design values — tokens only
