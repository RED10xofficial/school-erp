# ADR-001 — Cloudflare modular monolith (Hono + D1 + KV + R2)

**Status:** Accepted  
**Date:** 2026-07-16

## Context

ClassSync serves one Kerala school (~500–2 000 users) with strict DPDP requirements, bilingual UI, React Native mobile + React admin, and domains spanning roster, comms, fees, bus, and AI. Master Bruce declared Cloudflare as hosting platform with Hono, D1, KV, and R2. We need one deployable backend that teams can build incrementally (M0–M4) without premature microservice overhead.

## Decision

Adopt a **modular monolith** — single Hono Worker API with domain modules, **Cloudflare D1** for relational data (Drizzle ORM), **KV** for sessions/rate limits/idempotency, **R2** for file attachments — deployed to Cloudflare Workers with admin on Pages and mobile via Expo.

## Consequences

**Easier:**
- One codebase, one migration stream, simpler DPDP audit surface for single-school
- Edge latency aligns with NFR p95 < 400 ms
- Wrangler-native dev/prod parity; no server pool management
- Incremental milestones (M1 habit → M3 money) without service mesh

**Harder:**
- D1 SQLite limits (write contention, no native booleans/datetimes) — requires careful transaction design for fees/attendance
- Worker CPU/time limits for heavy reports — may need async queue later
- No live connection pool — batch D1 statements; watch subrequest counts
- Vendor concentration on Cloudflare — acceptable for v1 single-school deploy

## Alternatives considered

| Alternative | Why not chosen |
|-------------|----------------|
| **Node/Express on VPS + Postgres** | Bruce declared Cloudflare; higher ops burden for single school |
| **Microservices per domain** | Overkill for single-tenant; DPDP and RBAC cross-cut all modules |
| **Supabase / Firebase BaaS** | Less control over DPDP redaction, mode boundaries, and Indian compliance narrative |
| **Multi-school SaaS schema** | Explicitly out of scope — one school per install |

## Related

- `gothamFiles/docs/ARCHITECTURE.md`
- `gothamFiles/docs/DATABASE.md`
- `gothamFiles/docs/CONSTRAINTS.md`
- Track: **oracle** (DPDP)
