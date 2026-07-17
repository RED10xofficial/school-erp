# Alfred — feature loop

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## PHASE: feature_loop

*"One feature at a time, Master Bruce. Even you don't fight the whole of Gotham in a single evening."*

## Prerequisites (hard stop — Fox enforces)

Alfred must **not** write scaffold, folders, `package.json`, or product code until **all** are true:

| Gate | Requirement |
|------|-------------|
| Discovery | `phases.discovery.status: done` · `FEATURE_LIST.md` exists · **F1 = foundation** |
| Open questions | `OPEN_QUESTIONS.md` has zero unresolved items · `open_questions[]` empty in yaml |
| **PRD (mandatory)** | `phases.prd.status: done` · **`gothamFiles/docs/features/F*.md` per feature** — Fox Lock blocks code/tests until every PRD exists |
| Architecture | `phases.architecture.status: done` · `ARCHITECTURE.md`, `DATABASE.md`, `DX_SETUP.md`, `CICD.md`, `OBSERVABILITY.md`, `SECURITY.md`, `TEST_STRATEGY.md` |
| Cave | `architecture.cave_inspection: pass` · skill manifest approved |

**Excel / spreadsheet input:** Bruce's rows become `FEATURE_LIST.md` in **discovery** — not a shortcut to sub-step 3. Same rule for any pasted or listed features.

If any prerequisite fails → Receipt `Blocker: planning incomplete — [gap]` · **no scaffold**.

**Cross-feature:** F(n) cannot start until F(n-1) is `demo_approved` (Fox enforces).

**Run all sub-steps per feature. Start from the lowest incomplete step.**
Alfred checks `project-status.yml features[FN]` to determine where to begin.

**LEAN loop:** `node scripts/alfred-next.mjs` â†’ `@gothamFiles/.gate/preflight.json` + listed files only. New chat per sub-step.

**Skills for this sub-step** (token-optimal):
1. Always: `@.agents/skills/[project]/SKILL.md` (distilled index)
2. Plus: layer `path` entries from `gothamFiles/docs/SKILL-MANIFEST.yml` → `sub_step_load["N"]` for this sub-step
3. Sub-step 0 loads `design` + `design_craft` + `frontend` — PRD screen mapping (React-first, no HTML)
4. **Impeccable mandatory** when `custom.toml → impeccable_required = true` (default): Bat-computer always `@` `.cursor/skills/impeccable/SKILL.md` on design_system + sub-steps 0 / 4 / 4.5 for UI projects. No Figma → `/impeccable shape` at sub-step 0; `/impeccable audit` + Fox stamp before frontend done; `/impeccable critique` + Fox stamp before demo. See `design-tone.md`.
5. Read those SKILL.md files **before** writing code — implementation must follow them
6. Do not load the full manifest or re-run find-skills mid-loop

Alfred checks for parallel opportunities at the start of each feature milestone â€” see `robins.md`.

---

### F1 â€” Foundation scaffold (mandatory first feature, greenfield)

*"Before we install the security system, Master Bruce, we must build the cave itself â€” walls, wiring, and workbenches."*

**When:** First feature in `feature_loop` on a **NEW** project with no source tree. **Not** optional if `apps/` or equivalent does not exist.

**Stack-agnostic rule:** F1 ACs are derived from `CONSTRAINTS.md → stack.*` and `DX_SETUP.md`. Alfred adapts every AC to the declared stack. If `stack.frontend` is Vue, Svelte, or plain HTML/JS -- use that. If it is React -- use React. Never impose React or Tailwind on a project that declared a different stack. Sub-step 4 always follows CONSTRAINTS -- it never overrides them.

**PRD:** `gothamFiles/docs/features/F1-foundation.md` â€” acceptance criteria are **stack-specific**, derived from `DX_SETUP.md` + `ARCHITECTURE.md` + `DESIGN-TOKENS.md`. Alfred does not copy a generic list; he translates the locked stack into binary ACs.

**Typical AC categories (include only what applies):**

| Area | Examples (adapt per stack) |
|------|---------------------------|
| Monorepo | Yarn/npm workspaces; `apps/*`, `packages/*` paths from CONSTRAINTS |
| Backend shell | Hono/Express/FastAPI app boots; modular route folders; env/config pattern |
| Database | Drizzle/Prisma config; migration runner; empty or baseline migration |
| Cloud bindings | `wrangler.toml` D1/R2/KV bindings (if Cloudflare); `.env.example` |
| Frontend shell | React/Vue app boots; router stub; feature-folder layout per CONSTRAINTS |
| Styling | **Derive from CONSTRAINTS.md `stack.frontend`:** Tailwind v4 (verify via Context7: `@import "tailwindcss"`, `@tailwindcss/vite`, tokens in `@theme { }` from DESIGN-TOKENS.md) / plain CSS custom properties if no Tailwind declared / CSS Modules / styled-components / UnoCSS -- follow CONSTRAINTS exactly; never impose Tailwind on a non-Tailwind stack |
| DX | ESLint + Prettier (or stack equivalent); `yarn lint` / `yarn typecheck` scripts |
| Git hooks | Husky + lint-staged (or lefthook) per `DX_SETUP.md`; pre-commit runs lint on staged files |
| CI | Pipeline file stub runs lint + test (may be extended in CICD.md) |
| Health | `GET /health` returns `{ "status": "ok", "db": "ok", "uptime_s": N }` â€” 200 when healthy, 503 when DB unreachable. **Skip if project has no backend server.** |
| Shared | `packages/shared` types/utils if monorepo declares it |

**Sub-steps for F1 (differs from product features):**

| Sub-step | F1 behaviour |
|----------|----------------|
| 0 Design prep | **Skip HTML** â€” map PRD `screens:` to routes + DESIGN_SYSTEM components. Optional dev preview route for high visual risk only. |
| 0.5 Spike | Skip unless `risk: high` |
| 1 OpenAPI | **Minimal** â€” `gothamFiles/openapi/f1.yaml` with `GET /health` only |
| 2 Tests | Smoke tests: health 200; `yarn lint` exits 0; optional husky hook test |
| 3 Backend | **Primary work** â€” folder structure, package.json workspaces, API entry, DB package, wrangler/bindings. Wire SIGTERM graceful shutdown if `project.stack.hosting` is containerized (not serverless). |
| 3.5 Observability | Logger middleware stub per `OBSERVABILITY.md` |
| 4 Frontend | **Primary work** -- scaffold FE from CONSTRAINTS.md `stack.frontend` (React/Vue/Svelte/other); wire the declared styling system (Tailwind v4 CSS-first if declared, else CSS Modules / plain CSS); ESLint config; empty root component with design-system shell. No hardcoded values -- use tokens from DESIGN-TOKENS.md via `@theme` (Tailwind) or CSS custom properties (non-Tailwind). |

**Before sub-steps 3 and 4:** read `context7.md` â†’ query Context7 MCP for each stack library (Hono, Drizzle, Tailwind, React, Wrangler, etc.). Install **latest stable** unless `CONSTRAINTS.md` pins a version. Record versions in `DX_SETUP.md`.
| 4.5 Review | Verify layout matches ARCHITECTURE.md + CONSTRAINTS.md; no product routes beyond `/health` |
| 5 Demo | Bruce runs: `yarn install`, `yarn dev`, `yarn lint`, test commit triggers husky â†’ **"I approve"**. On approval, Fox captures perf baseline (see below). |

**F1 performance baseline (on demo_approved):**

Fox captures baseline immediately after Bruce approves F1 and writes `gothamFiles/.gate/perf-baseline.json`:

```json
{
  "captured_at": "ISO",
  "health_p50_ms": N,
  "health_p95_ms": N,
  "js_bundle_kb": N,
  "css_bundle_kb": N
}
```

Commands (adapt per stack):
```bash
# Health latency (curl 10 times, median)
for i in {1..10}; do curl -o /dev/null -s -w "%{time_total}\n" http://localhost:PORT/health; done

# Bundle size
du -k dist/*.js dist/*.css 2>/dev/null || du -k .next/static/chunks/*.js 2>/dev/null
```

Sub-step 5.5 milestone perf gate compares against this baseline. If baseline capture fails (no server): log `perf-baseline: skipped` and continue.

---

**Alfred announces after F1:**

```
Foundation is complete, Master Bruce. The monorepo boots, lint and hooks are wired,
and design tokens are applied. Gatekeeper: PASS.

Product features begin at F2. Next: F2 design prep (sub-step 0). Alfred proceeds unless Bruce says wait.
```

**Do not** fold scaffold into F2 auth or any product feature. **Do not** start product OpenAPI until F1 is `demo_approved`.

---

### Sub-step 0 â€” Design prep (React-first â€” no HTML)

*"The interface intent is decided before the foundation, Master Bruce. We build it once in React â€” not twice in HTML."*

**Skip when:** `project.type: api / cli / library` OR PRD has no `## Screens` ACs (feature is backend-only with no user-facing surface). Set `features[FN].design: skipped` in yaml.

**Executor:** **Stephanie Brown** â€” briefing in `robins.md`. Alfred synthesises when she reports back.

Read **`design-tone.md`** (Steps 5â€“6). **Do not** create HTML mockups. Map screens in PRD; visual approval happens at demo (sub-step 5).

```
Alfred, read @.cursor/skills/alfred/design-tone.md @gothamFiles/docs/DESIGN.md
       @gothamFiles/docs/features/FN-[name].md @gothamFiles/docs/DESIGN_SYSTEM.md
       @.cursor/skills/impeccable/SKILL.md   # when impeccable_required (default)

For each screen implied by acceptance criteria:
1. Update PRD screens: field — route + DESIGN_SYSTEM components + linked ACs (design-tone.md Step 5)
2. **No Figma / sparse references:** run `/impeccable shape <feature>` — confirm UX brief before intent lock. Do not invent screens from generic SaaS templates.
3. High visual risk only: optional dev preview route with real React components + @theme tokens — not HTML
4. Flag any AC with no matching screen element

If Bruce provides Figma URLs: record in screens: field; skip mockups; still load Impeccable for anti-slop at build.

Update project-status.yml features[FN].design: true when screen mapping is complete.

**Intent lock (before sub-step 1):**
1. Five-bullet reflect-back to Bruce: what · who · done-when · out of scope · security touch
2. Bruce *proceed* or one correction — then set `requirements_clarity: pass`
3. Write `gothamFiles/docs/features/FN-[name].execution.md` from template (`templates/FN.execution.md.stub`) — LEAN loops `@` this instead of full PRD when present
4. Set `execution_doc: true` in yaml

Visual sign-off: demo sub-step 5 — Bruce patches via design-tone.md Step 6.
Optional: gothamFiles/.approvals/FN.design after Bruce approves at demo.
```

---

### Sub-step 0.5 â€” Spike (only for features with risk: high in PRD)

*"Before we commit resources, Master Bruce, let us confirm the ground will hold."*

```
Alfred, read @gothamFiles/docs/features/FN-[name].md

Time-boxed technical investigation â€” NO implementation code:
1. State the technical unknown in one sentence
2. List viable approaches (max 3) with honest trade-offs
3. Recommend one approach with a one-sentence rationale
4. List any architecture changes this finding requires

Output: gothamFiles/docs/spikes/FN-spike.md â€” maximum 1 page.
Alfred, if this spike suggests an architecture change â†’ STOP. Report to Bruce before proceeding.
Alfred, if investigation reveals a simpler path â†’ note it and ask Bruce to confirm.

Update project-status.yml features[FN].spike: true
```

---

### Sub-step 1 â€” OpenAPI contract

*"Agree on the terms before the work begins, Master Bruce."*

```
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/docs/ARCHITECTURE.md
(If spike was run: also read @gothamFiles/docs/spikes/FN-spike.md)

If gothamFiles/openapi/fN.yaml already exists (prior milestone): run breaking change check per `engineering-gates.md` Â§10 before modifying.

Write gothamFiles/openapi/fN.yaml for FN only:
- All endpoints this feature needs (paths, methods)
- Request body schemas with required fields and types
- Response schemas for success and each error case using the standard error shape from ARCHITECTURE.md â†’ API conventions (never invent a different error structure per endpoint)
- Status codes (200, 201, 400, 401, 403, 404, 422, 500 as appropriate)
- Auth: mark endpoints requiring authentication per the Security section of the PRD
- **AC contract:** each operation carries `x-ac-ids: ["1", "AC-2"]` listing PRD acceptance criteria it satisfies — Fox requirements gate matches on this (not keyword guess)
- List endpoints (returning arrays): add pagination query params and paginated response wrapper per ARCHITECTURE.md → API conventions pagination strategy (cursor or offset — not both)
- Define `#/components/schemas/Error` and `#/components/schemas/Paginated` in f1.yaml (foundation feature); all subsequent fN.yaml files reference them via `$ref`

Alfred, flag any endpoint not required by an acceptance criterion.
No endpoints for other features.

Validate the OpenAPI file before marking done:
```bash
# Spectral (preferred â€” install once: npm i -g @stoplight/spectral-cli)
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

### Sub-step 2 — Tests

*"We test first, Master Bruce. We do not discover a flaw by deploying to Gotham."*

**Wave patrol (default):** When `FN-tasks.json` has pending tasks, Fox builds `FN-wave.json` — Alfred dispatches one fresh Task per task (TDD red only). Main thread merges receipts; `Fox --tasks --pass Tn` after each.

```
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/openapi/fN.yaml

Write tests for FN:
- One test per acceptance criterion â€” name matches the criterion text
- API/integration tests for each endpoint in gothamFiles/openapi/fN.yaml
- Auth tests: at least one test verifying unauthorised access is rejected (if auth required)
- Edge case tests for error states in the PRD
- Framework: [from CONSTRAINTS â€” vitest / jest / pytest / etc.]
- Tests MUST fail before implementation. Do not mock the real logic.

Alfred, flag any test that would pass before any code is written.
No implementation code â€” tests only.

Append rows to `gothamFiles/docs/TRACEABILITY.md` per `engineering-gates.md` Â§5 (one row per AC).

Update project-status.yml features[FN].tests: true
```

**Fox gate (Alfred runs before sub-step 3):** `node scripts/alfred-fox.mjs --analyze --feature FN` â€” PRD â†” OpenAPI â†” TRACEABILITY aligned. Fix FAIL before backend.

---

### Sub-step 2.5 â€” E2E tests (conditional â€” most projects skip this)

*"The full journey must be tested, Master Bruce â€” not just the individual steps."*

**Skip entirely when ANY of:**
- `TEST_STRATEGY.md â†’ ## Pyramid â†’ E2E: 0%` (api-only, CLI, library, headless)
- `project.type` â‰  `web-app`
- `complexity: lite` (bat-signal track or gotham-lite)
- No browser interaction in any feature AC

**Run only when:** `project.type: web-app` AND `TEST_STRATEGY.md E2E% > 0` AND feature has a user-facing screen with a journey.

```
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/openapi/fN.yaml
(After architecture: use @.agents/skills/[project]/SKILL.md)

Write E2E tests for FN's critical user journey:
- Tool: [from CONSTRAINTS â€” Playwright preferred / Cypress / Puppeteer]
- Cover: the single most important user flow end-to-end (login â†’ action â†’ outcome)
- Auth: start from unauthenticated state; complete login flow before testing feature
- One happy path + one rejection path (unauthorised or invalid input)
- Do NOT duplicate unit/integration assertions â€” E2E tests the journey, not the units

File location: e2e/FN-[name].spec.ts (or equivalent per stack)

Alfred, flag if E2E test would pass against a mock server â€” it must hit the real app.
No implementation code â€” tests only.

Update project-status.yml features[FN].e2e: false (set true after sub-step 3 makes them pass)
```

---

### Sub-step 3 — Backend loop

*"The foundations first, Master Bruce. Always the foundations."*

**Wave patrol (default):** One fresh Task per pending `FN-tasks.json` entry — backend impl only. Alfred main thread: dispatch → `--pass Tn` → verify → Receipt.

```
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/openapi/fN.yaml @gothamFiles/docs/ARCHITECTURE.md @gothamFiles/docs/DATABASE.md @gothamFiles/docs/CONSTRAINTS.md
(After architecture: use @.agents/skills/[project]/SKILL.md instead of ARCHITECTURE.md + DATABASE.md)

Before implementing: read `context7.md` â†’ query Context7 MCP for libraries touched (Hono, Drizzle, etc.) if MCP available.

Implement FN backend:
- **Follow CONSTRAINTS.md / ARCHITECTURE.md:** modular monolith module boundaries, monorepo paths â€” no cross-module leaks
- Routes and handlers matching gothamFiles/openapi/fN.yaml exactly
- Database queries for FN only â€” no schema changes outside FN scope
- **F1 only â€” connection pool bootstrap:** configure the DB client using the pool settings declared in ARCHITECTURE.md Â§ Database (min, max, idleTimeout, acquireTimeout). Never leave library defaults. Log the resolved pool config at startup (INFO level). Wire pool-wait and pool-exhausted log events per OBSERVABILITY.md Â§ 3.
- Auth middleware per the Security section of the PRD
- Input validation for all fields flagged in PRD Security section
- If PRD Security â†’ Rate limiting needed = Y: wire rate limiting middleware at this step (express-rate-limit / slowDown / fastapi-limiter / throttle â€” pick from CONSTRAINTS). Do not defer to code review â€” build it now.
- Error responses must use the standard shape from ARCHITECTURE.md â†’ API conventions â€” no ad-hoc error formats.
- List endpoints (returning arrays) must apply the pagination strategy from ARCHITECTURE.md â†’ API conventions. Do not return unbounded arrays.
- If migration adds a new entity or new filter column: check DATABASE.md index table â€” if the access pattern has no index, add it in the same migration file.
- If ARCHITECTURE.md or SECURITY.md declares multi-tenant: every query on a tenant-owned entity must filter by `tenant_id` from request context â€” never from the request body.

Alfred, flag any endpoint being added that is not in gothamFiles/openapi/fN.yaml.
If PRD feature_flag = Y: wrap feature entry point behind the flag key; set features[FN].feature_flag: true.
If feature calls any external API: apply resilience patterns per `engineering-gates.md` Â§12 (timeout, retry, error boundary, fallback).
If a migration file is added: run migration safety review per `engineering-gates.md` Â§9 before applying.
Run tests after each change.
Stop when: all FN tests pass and lint is clean.
Max 5 iterations â€” then stop and report blockers. Do not continue.
Branch: feature/fN-[name]

Update project-status.yml features[FN].backend: true when green.
```

---

### Sub-step 3.5 â€” Observability wiring

*"What cannot be observed cannot be trusted, Master Bruce. Every feature must speak."*

**Sub-step 3.5 is mandatory** for all tracks including gotham-lite and bat-signal. Minimum scope for lite/bat-signal: WARN/ERROR log on the critical path only (2â€“3 lines). Full scope for gotham/oracle.

**Skip only when:** `custom.toml â†’ skip_observability_lite = true` is explicitly set by the team admin. This is an opt-out, not an opt-in. Alfred logs the skip reason in `notes[]`.

```
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/docs/OBSERVABILITY.md
(After architecture: use @.agents/skills/[project]/SKILL.md)

Wire observability for FN backend:
1. Critical path logging: INFO log on every successful operation entry point
   - Include: user_id (if authed), feature, action, duration_ms
2. Error logging: ERROR log on every caught and uncaught exception
   - Include: error message, stack trace reference, input context (sanitised â€” no PII unless flagged safe in NFR.md)
3. Auth failure logging: WARN log on every 401/403 â€” include endpoint, IP (if available), reason
4. Slow operation warnings: WARN log if any DB query or external call exceeds threshold from OBSERVABILITY.md
5. Error capture: confirm Sentry (or equivalent) SDK is capturing unhandled exceptions for FN routes
6. Verify: run tests, check that error paths produce log output

Alfred, flag any error branch in the PRD that has no log statement.
Alfred, flag any log statement containing raw PII not approved in NFR.md.
No new routes â€” observability wiring only.

Update project-status.yml features[FN].observability: true
```

---

### Sub-step 4 â€” Frontend loop

*"The interface is what Master Bruce shows the world. Make it count."*

**Skip when:** `project.type: api / cli / library` OR this specific feature has no screen ACs (pure backend endpoint, background job, webhook handler). Set `features[FN].frontend: skipped` in yaml â€” not false.

```
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/openapi/fN.yaml @gothamFiles/docs/DESIGN_SYSTEM.md @gothamFiles/docs/DESIGN-TOKENS.md @gothamFiles/docs/CONSTRAINTS.md
(After architecture: use @.agents/skills/[project]/SKILL.md)

Before implementing: read `context7.md` â†’ query Context7 MCP for React, Tailwind v4, router, state lib, etc. if MCP available.
Read `.cursor/rules/tailwind-design.mdc` â€” Tailwind v4 default, semantic tokens only.

Implement FN frontend â€” **primary design surface** (React-first, no HTML mockups):
- Screens and components for FN only â€” per PRD screens: mapping
- **Follow CONSTRAINTS.md:** feature-sliced structure, state library, Tailwind v4 CSS-first + `@theme` tokens
- Use DESIGN_SYSTEM components throughout â€” no one-off primitives per screen
- **No hardcoded styling:** no arbitrary values (`pt-[10px]`), no raw palette (`bg-red-500`), no inline hex â€” tokens only
- API calls matching gothamFiles/openapi/fN.yaml exactly â€” no invented endpoints
- Follow DESIGN_SYSTEM.md: layout, components, spacing, patterns
- `{/* AC-N: description */}` comments on blocks tied to acceptance criteria
- Loading, error, and empty states for every async operation
- WCAG level from NFR.md â€” apply to all interactive elements
- If NFR.md i18n = Y: all user-visible strings must use the i18n library â€” no hardcoded text

Alfred, flag any API call not in gothamFiles/openapi/fN.yaml.
Alfred, flag any hardcoded Tailwind value or missing token.
Alfred, flag any hardcoded string if i18n = Y.
No screens for other features.
Stop when: build passes and smoke test for FN is green.

**Impeccable audit (mandatory when impeccable_required — default):**
1. Load @.cursor/skills/impeccable/SKILL.md → `/impeccable audit` on FN screens/routes
2. Fix P0/P1 findings (or rework via polish/typeset/colorize/layout)
3. Stamp: `node scripts/alfred-fox.mjs --impeccable-audit --feature FN --verdict PASS --summary "one line"`
Do not set frontend: true without the audit stamp when impeccable_required — Fox design-gate blocks demo.

Update project-status.yml features[FN].frontend: true
```

---

### Sub-step 4.5 â€” Code review (adversarial â€” reviewer ≠ author)

*Even the finest work deserves a second pair of eyes before it leaves the cave, Master Bruce.*

**No agent reviews its own output.** Fox dispatches two independent Task subagents -- Bugbot (code quality + logic bugs) and Security Review (OWASP, auth, secrets) -- running in parallel with genuine model independence. Alfred synthesises both reports. Bruce sees one summary receipt.

**Fox dispatch (Alfred launches both in parallel, silently):**

```
BUGBOT SUBAGENT (Task -- subagent_type: bugbot, readonly: true, run_in_background: true):
  Full Repository Path: [workspace root]
  Diff: branch changes
  Change Description:
    feature/fN-[name] (modified) -- routes, handlers, schema, frontend components for FN

SECURITY SUBAGENT (Task -- subagent_type: security-review, readonly: true, run_in_background: true):
  Full Repository Path: [workspace root]
  Diff: branch changes
  Custom Instructions: Focus on auth middleware, OWASP top-10, input validation,
    secrets exposure, SQL injection, IDOR, rate limiting. Cross-check against
    gothamFiles/docs/SECURITY.md and gothamFiles/openapi/fN.yaml auth specs.
    Flag any gap between OpenAPI auth requirements and implementation.
```

**Alfred synthesises after both complete:**
- Merge findings; de-duplicate overlapping observations
- Apply all FAIL-severity findings in one pass -- Fox `--verify`
- CONCERNS findings: list in receipt with recommended action (max 5 lines)
- Log to `gothamFiles/.gate/FN-review.json`: `{ bugbot_verdict, security_verdict, findings_count, fixed_count }`
- Receipt: `Reviewers: bugbot [PASS|FAIL] / security [PASS|FAIL] -- [N] findings fixed. Gate: PASS|CONCERNS|FAIL`
- Bruce never reads subagent briefs; Alfred never mentions skill names

**Fallback (Task subagents unavailable this session):** Alfred voices three reviewer perspectives sequentially -- Red Teamer (exploits, broken assumptions), Security Auditor (auth, OWASP, secrets), Pragmatist (abstraction, YAGNI). Three full passes, not three sentences. Log `review_method: inline_fallback` in verify-last.json. Receipt notes: *"Inline review only -- independent subagents unavailable."*

**Full checklist** (Robin reviews against these — Alfred does not re-run if Robin PASS):

`
Alfred, read @gothamFiles/docs/features/FN-[name].md @gothamFiles/openapi/fN.yaml
(After architecture: use @.agents/skills/[project]/SKILL.md)

Review branch feature/fN-[name] against these criteria:

SECURITY
- [ ] Every endpoint in openapi/fN.yaml has its auth middleware applied per PRD
- [ ] All input fields flagged in PRD Security section are validated
- [ ] No secrets, tokens, or PII in logs or response bodies beyond what NFR.md approves
- [ ] Rate limiting wired if PRD Security section flags it

OWASP (check only the risks flagged in PRD Security â†’ OWASP relevance field)
- [ ] **IDOR**: resource ownership verified â€” user can only access their own records (not just auth, but scope)
- [ ] **XSS**: user input never rendered as raw HTML; output encoding enforced (React escapes by default â€” flag `dangerouslySetInnerHTML`)
- [ ] **SQLi**: all DB queries use parameterized statements / ORM â€” no string concatenation in queries
- [ ] **CSRF**: state-changing requests require CSRF token or SameSite cookie + origin check
- [ ] **SSRF**: if feature accepts URLs as input â€” validate against allowlist, block internal IP ranges
- [ ] **Broken Auth**: session tokens have expiry; logout invalidates server-side session
(Skip OWASP rows where PRD Security â†’ OWASP relevance = "none")

CONTRACT COMPLIANCE (contract drift check)
- [ ] No routes exist that are not in gothamFiles/openapi/fN.yaml
- [ ] Response shapes match openapi schemas exactly â€” no extra or missing fields
- [ ] All error status codes match openapi definitions
- [ ] All error responses use the standard shape from ARCHITECTURE.md â†’ API conventions (no ad-hoc error formats)
- [ ] Rate limiting: if PRD Security â†’ Rate limiting needed = Y, confirm middleware is wired â€” flag if absent
- [ ] List endpoints (returning arrays): pagination applied per ARCHITECTURE.md strategy â€” no unbounded array response
- [ ] New filter/sort columns: corresponding index declared in DATABASE.md and in the migration file
- [ ] Multi-tenant (when declared): every query on tenant-owned data filters by tenant_id from context â€” no caller-supplied tenant_id trusted
- [ ] Concurrent access (when PRD Security â†’ concurrent access risk = Y): shared resource uses atomic DB operation, optimistic lock, or queue â€” no unguarded read-modify-write
- [ ] DB connection pool (F1 check only): pool config is explicit (min/max/timeouts declared in code, not left at library defaults); pool-wait log event is wired
- [ ] Implementation matches PRD acceptance criteria

If 8+ files changed in this feature: run checkpoint walkthrough â€” what changed, blast-radius spots tagged [auth][schema][billing], 2â€“5 manual checks before demo.

CODE QUALITY
- [ ] Lint passes with zero errors
- [ ] Type-check passes (for typed stacks)
- [ ] No TODO or FIXME comments left unlogged â€” any found go to tech_debt[]
- [ ] No hardcoded config values â€” all env vars listed in ARCHITECTURE.md
- [ ] `.env.example` contains every env var used in code â€” no undocumented vars; no real secrets in the file
- [ ] No hardcoded Tailwind values â€” semantic tokens only per `tailwind-design.mdc`
- [ ] Typography and color from DESIGN-TOKENS via `@theme`, not framework defaults
- [ ] Headlines pass word-swap test; no slop blocklist patterns (design-tone.md)
- [ ] i18n (when `project.i18n: true`): zero hardcoded strings, RTL logical CSS, plural via library â€” per `engineering-gates.md` Â§11

RESPONSIVE (when DESIGN.md context of use â‰  desktop-only)
- [ ] Layout tested at mobile (375px), tablet (768px), desktop (1280px) â€” no overflow or broken grid
- [ ] No fixed-width containers that clip on small screens (`width: 347px` â†’ `max-w-full`)
- [ ] Touch targets â‰¥ 44px on mobile viewport
- [ ] Tables/data grids scroll horizontally or collapse on small screens

ACCESSIBILITY (when NFR.md WCAG â‰  none)
- [ ] All interactive elements reachable via keyboard (Tab order logical)
- [ ] Focus ring visible on every focused element (no `outline: none` without replacement)
- [ ] All images have `alt` text; decorative images have `alt=""`
- [ ] Form inputs have associated `<label>` or `aria-label`
- [ ] Error messages announced to screen readers (`role="alert"` or `aria-live`)
- [ ] Touch targets â‰¥ 44Ã—44px on interactive elements
- [ ] Page has `<h1>` and heading hierarchy is logical (no skipped levels)
- [ ] Skip-to-content link present (if page has nav + main content)

OBSERVABILITY
- [ ] Critical path has INFO log
- [ ] All error branches have ERROR log
- [ ] Sentry (or equivalent) capturing unhandled exceptions

EXTERNAL API (when feature calls external services)
- [ ] All external calls have explicit timeout
- [ ] Transient errors (429/5xx) have retry with backoff (max 3, exponential)
- [ ] External failure returns graceful response â€” not unhandled exception
- [ ] API keys from env vars only â€” not hardcoded
- [ ] Slow call logged as WARN per OBSERVABILITY.md threshold

SCOPE
- [ ] No tables, routes, or components outside FN scope
- [ ] No features in docs/PROPOSED.md silently added

For any issue found: describe it and the corrected approach. Do not fix silently.
For any TODO/FIXME found: add to project-status.yml tech_debt[].
If all checks pass: generate PR description and confirm ready for demo.

PR description (write to `gothamFiles/.gate/FN-pr.md`):
```markdown
## FN â€” [Feature Name]

**User story:** [from PRD]

**Changes**
- [backend: what routes/handlers added]
- [frontend: what screens/components added]
- [schema: migrations if any]

**ACs covered:** [list from PRD â€” all must be present]
**Security:** [auth middleware, input validation, rate limiting â€” or "none required"]
**Test evidence:** [N/N tests pass Â· coverage N%]
**Breaking changes:** [none | describe if openapi_breaking_change: true]
**Manual verification:** [2â€“3 steps reviewer should test]
```

Update project-status.yml features[FN].code_review: true
```

---

### Sub-step 5 â€” Demo, design review, and approve

*"I'll have the cave ready, Master Bruce. The rest is up to you."*

```
Alfred, FN demo complete. [I approve / I found these issues: describe]

Design review (design-tone.md Step 6): if Bruce sends visual patches, classify L1/L2/L3,
update docs â†’ @theme/components â†’ React, re-demo until approved.

If `custom.toml â†’ staging_demo = true`: Alfred confirms staging URL is live and smoke passes before accepting "I approve". Alfred asks Bruce for the staging URL on first feature if not in CICD.md.

**Fox before demo (web-app):** `/impeccable audit` → `--impeccable-audit` stamp → `/impeccable critique` → `--design-critique` stamp → `--design-gate` → `--converge` — every AC covered. Fix gaps; re-run until PASS (skipped when `converge_required = false` or `track: bat-signal`; audit stamp skipped only when `impeccable_required = false`).

If approved:
- TRACEABILITY.md covers every AC for FN (Gatekeeper checks)
- Write gothamFiles/.approvals/FN.demo containing: approved by Bruce on [date]
- Update project-status.yml features[FN].demo_approved: true
- Move FN to âœ… Completed in ROADMAP.md (root)
- Check milestone: all features demo_approved â†’ run **milestone bat-signal debrief** below
- Move next pending feature to ðŸš§ In Progress
- Set current_feature to next pending feature
- If all features done â†’ set current_phase: done
- Check for parallel opportunity in next milestone â†’ flag if Robins can help
- Tell me the next step, Alfred.

If issues found:
- Add to project-status.yml notes
- Tell me which sub-step to re-run and give me the corrected prompt.

Alfred, do not set demo_approved: true unless I say "I approve."
Alfred, do not set demo_approved: true without gothamFiles/.approvals/FN.demo â€” Gatekeeper blocks it.
```

---

### Milestone bat-signal debrief (when all milestone features demo_approved)

```
Alfred, milestone [M1] complete.

1. List tech_debt[] entries from this milestone
2. Update .agents/skills/[project]/SKILL.md with gotchas learned
3. NFR spot-check â€” did we meet targets? Run perf gate 5.5 if OBSERVABILITY has ## SLOs
4. Propose next milestone scope from PROPOSED.md
5. Set milestone status: complete in project-status.yml
6. Print Bat-computer next step
```

---

### Sub-step 5.5 â€” Performance gate (mandatory when NFR has numeric targets)

*"Numbers do not lie, Master Bruce. Let us see if we have met our promises."*

*Run when `OBSERVABILITY.md` has an ## SLOs section (`engineering-gates.md` Â§7). Skip for best-effort only.*

```
Alfred, read @gothamFiles/docs/NFR.md
(After architecture: use @.agents/skills/[project]/SKILL.md for run commands)

Run a time-boxed performance check for the FN endpoints:
1. Tool: k6 (preferred) or Artillery â€” install if not present
2. Test: [X] virtual users, [Y] seconds against the staging endpoint for FN
3. Measure: p50, p95, p99 latency + error rate
4. Compare to NFR.md targets:
   - p95 < [target] ms â†’ PASS
   - Error rate < 1% â†’ PASS
5. Output: gothamFiles/docs/PERF-FN.md â€” test config, results table, pass/fail verdict

If FAIL: identify the bottleneck (DB query, N+1, missing index, payload size) and report.
Alfred, do not proceed to demo if performance targets are specified and this step is FAIL.
Do not optimise blindly â€” report and wait for Master Bruce's decision.
```

---

