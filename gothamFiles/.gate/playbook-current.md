# Playbook (compiled)

> Fox sub-step 1 only — full shard: `.cursor/skills/alfred/playbook-feature-loop.md`

## Prerequisites (hard stop — Fox enforces)

Alfred must **not** write scaffold, folders, `package.json`, or product code until **all** are true:

| Gate | Requirement |
|------|-------------|
| Discovery | `phases.discovery.status: done` · `FEATURE_LIST.md` exists · **F1 = foundation** |
| Open questions | `OPEN_QUESTIONS.md` has

### Sub-step 1 — OpenAPI contract

*"Agree on the terms before the work begins, Master Bruce."*

```
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/docs/ARCHITECTURE.md
(If spike was run: also read @gothamFiles/docs/spikes/FN-spike.md)

If gothamFiles/openapi/fN.yaml already exists (prior milestone): run breaking change check per `engineering-gates.md` §10 before modifying.

Write gothamFiles/openapi/fN.yaml for FN only:
- All endpoints this feature needs (paths, methods)
- Request body schemas with required fields and types
- Response schemas for success and each error case using the standard error shape from ARCHITECTURE.md → API conventions (never invent a different error structure per endpoint)
- Status codes (200, 201, 400, 401, 403, 404, 422, 500 as appropriate)
- Auth: mark endpoints requiring authentication per the Security section of the PRD
- **AC contract:** each operation carries `x-ac-ids: ["1", "AC-2"]` listing PRD acceptance criteria it satisfies — Fox requirements gate matches on this (not keyword guess)
- List endpoints (returning arrays): add pagination query params and paginated response wrapper per ARCHITECTURE.md → API conventions pagination strategy (cursor or offset — not both)
- Define `#/components/schemas/Error` and `#/components/schemas/Paginated` in f1.yaml (foundation feature); all subsequent fN.yaml files reference them via `$ref`

Alfred, flag any endpoint not required by an acceptance criterion.
No endpoints for other features.

Validate the OpenAPI file before marking done:
```bash
# Spectral (preferred — install once: npm i -g @stoplight/spectral-cli)
spectral lint gothamFiles/openapi/fN.yaml

# Fallback: swagger-cli
npx swagger-cli validate gothamFiles/openapi/fN.yaml
```
Gate: lint must exit 0. Errors block openapi: true. Warnings: log in notes[], continue.

Done when every AC has a matching endpoint or schema and OpenAPI lint passes.
Fox: `node scripts/alfred-fox.mjs --requirements --feature FN` — AC ids, execution doc, AC↔OpenAPI mapping. FAIL blocks openapi: true.
Update project-status.yml features[FN].openapi: true
```

---
