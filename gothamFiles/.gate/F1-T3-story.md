# Story — F1 T3

> Fox-compiled — wave/Robin read this only, not full PRD.

## Mission
[AC 3] EN + ML i18n keys render in admin (toggle) and mobile (device locale)

## Acceptance
- [AC 3] EN + ML i18n keys render in admin (toggle) and mobile (device locale)

## Deliverables
- openapi: `gothamFiles/openapi/f1.yaml`
- i18n: `packages/i18n/`

## PRD excerpt
```
# F1 — Foundation / project scaffold

## User Story
As a developer, I want a monorepo scaffold (React Native mobile, React admin, Hono on Cloudflare with D1/KV/R2, EN+ML i18n wiring, CI smoke) so that product features can ship on a known stack.

## Acceptance Criteria
1. Repo contains `apps/mobile` (React Native), `apps/admin` (React), and `apps/api` (Hono) that boot in local/dev documented in DX notes.
2. API deploys to Cloudflare Workers config with D1, KV, and R2 bindings declared (may be stubbed).
3. i18n keys load for **English** and **Malayalam** in admin and mobile shells (at least one shared string each).
4. CI runs a smoke job that typechecks or builds API + admin successfully.
5. No product business routes beyond health/ready are required in F1.

## Screens
- admin shell → `/` · components: AppShell (admin-sidebar stub), Card, Button (locale toggle) · AC: 1, 3
- mobile shell → App root · components: SafeAreaView, Card, Text (i18n sample) · AC: 1, 3
- api health → `GET /v1/health` · no UI · AC: 2, 5

## Edge Cases & Error States
- [note] Foundation — domain edge ACs deferred to product features (playbook skip for type: foundation)

## Security
- [x] Auth required: N (scaffold only; auth lands in F2)
- [x] Auth scope: public health endpoints only
- [x] Input fields at risk: none
- [x] Sensitive data in response: N
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: none
- [x] Concurrent access risk: N

## Feature flag
- Required: N

## Out of Scope (this feature)
- Product RBAC, roster, chat, fees, AI
- Production secrets beyond placeholder env templates

## Risk
- Level: low

```

## STOP WHEN
Task scope done, lint-clean, no yaml edits.

## DO NOT
Extra scope, abstractions, project-status.yml flags.
