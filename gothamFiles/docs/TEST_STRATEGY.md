# Test Strategy — ClassSync

## Pyramid

| Layer | % | Scope |
|-------|---|-------|
| **Unit** | 70 | validators, redaction, RBAC helpers, fee idempotency logic |
| **Integration** | 20 | Hono routes against D1 (miniflare/wrangler test), Drizzle repos |
| **E2E** | 10 | Playwright admin critical paths; Detox/Maestro smoke on mobile (M1+) |

E2E covers: login, mode switch, child switcher, attendance submit, fee pay happy path (staging Razorpay test mode).

## Tools

| Layer | Tool |
|-------|------|
| Unit / Integration | **Vitest 3** |
| API HTTP | `hono/testing` + `wrangler unstable_dev` / `@cloudflare/vitest-pool-workers` |
| E2E web | **Playwright** |
| E2E mobile | **Maestro** (or Detox if Expo constraints require) |
| Load | **k6** (`tests/load/smoke.js`) — CI staging gate |
| Coverage | Vitest v8 — target 80% on `apps/api/src/modules` by milestone debrief |

## Database isolation strategy

- [x] **Dedicated test D1 per run** — `@cloudflare/vitest-pool-workers` with ephemeral local D1; migrations applied in `globalSetup`; database wiped between test files.
- Integration tests **must not** hit staging/production D1.
- Seed fixtures via factory helpers in `packages/db/test/factories.ts`.

## Rules

- Every AC → row in `TRACEABILITY.md` before demo (sub-step 2 onward).
- Auth endpoints: at least one reject-unauthorised test per protected route group.
- DPDP: tests for freeze 403, AI scrub fail-closed, no name in provider payload mock.
- F14: concurrent pay race — only one succeeds.
- F3: cross-mode API returns 403.
- DB isolation enforced — flag any test hitting DB without test binding.

## Perf

**k6 smoke on staging** before prod deploy — mandatory (NFR p95 < 400 ms, error rate < 1%).

Milestone debrief (M1, M2, …): expand load script with real authenticated endpoints.

## Feature-flag testing

Features behind flags (`ff_fees_razorpay`, `ff_ai_progress`): tests cover both off (403/hidden) and on paths when flag enabled in test env.

## Traceability starter

Create `gothamFiles/docs/TRACEABILITY.md` at F1 sub-step 2 with header row; append per AC during build.
