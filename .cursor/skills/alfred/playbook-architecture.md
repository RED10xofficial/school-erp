# Alfred — architecture phase

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## PHASE: architecture

*"Going straight to code without a blueprint, Master Bruce? Even the Batcave had schematics."*

Read `@gothamFiles/.gate/engineering-gates-current.md` when in preflight `files[]` (Fox phase compile); else `engineering-gates.md` §2–§4 and §7 before writing.

**Don gate (§2):** if stack not in `CONSTRAINTS.md` / `project.stack` → summon Don first; set `stack_decided: true`.

**Files produced:**
- `gothamFiles/docs/ARCHITECTURE.md`
- `gothamFiles/docs/DATABASE.md` ← mandatory
- `gothamFiles/docs/CICD.md` ← mandatory
- `gothamFiles/docs/OBSERVABILITY.md` ← mandatory (+ SLO table if NFR has numeric targets — §7)
- `gothamFiles/docs/DX_SETUP.md` ← mandatory
- `gothamFiles/docs/SECURITY.md` ← mandatory (§3)
- `gothamFiles/docs/TEST_STRATEGY.md` ← mandatory (§4)
- `gothamFiles/docs/adr/ADR-001-[decision].md` ← first ADR
- `.cursor/rules/code-structure.mdc` ← tailored to the selected stack

---

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md @gothamFiles/docs/CONSTRAINTS.md @gothamFiles/docs/NFR.md @gothamFiles/.gate/engineering-gates-current.md (or @.cursor/skills/alfred/engineering-gates.md if compile absent) and all @gothamFiles/docs/features/

If stack not declared: run Don gate (engineering-gates.md §2) first.

Tailor `.cursor/rules/code-structure.mdc` after the stack is locked:
- Preserve the framework-neutral 300-line source limit and documented exceptions.
- Set `globs` to the project's actual handwritten source extensions and set `alwaysApply: false`.
- If the UI stack is component-based, use its native term and file convention: component, view, widget, screen, page, or equivalent. Never assume React.
- If the project has database or validation schemas, require one domain/entity per file and an index/registry that only re-exports or registers them. Omit schema rules when schemas do not exist.
- Merge with an existing project rule; do not erase unrelated project conventions.

Write files A–H:

────────────────────────────────────────
A. gothamFiles/docs/ARCHITECTURE.md
────────────────────────────────────────
1. Architecture pattern: state [Monolith / Modular Monolith] from NFR.md. One sentence justification.
2. Folder structure — tree (monorepo or separate apps)
3. Frontend: framework, routing, state management
   If NFR.md i18n = Y: include string library choice and locale routing strategy.
4. Backend: framework, route groupings, auth middleware
5. Database: tool choice, connection pool configuration.
   Alfred declares the pool at architecture — never leaves library defaults undocumented:

   | Setting | Recommended starting point | Notes |
   |---------|---------------------------|-------|
   | `min` | 2 | Keep warm connections alive |
   | `max` | 10 | Starting point — raise after load test if pool-wait appears in logs |
   | `idleTimeoutMillis` | 30 000 ms | Release idle connections back to DB |
   | `acquireTimeoutMillis` | 5 000 ms | Fail fast if pool exhausted — do not queue forever |
   | `connectionTimeoutMillis` | 3 000 ms | Fail fast on DB unreachable |

   Rules:
   - Serverless (Lambda, Workers, Vercel Edge): use a connection pooler (PgBouncer, Neon, Supabase pooler) — direct pools don't work with ephemeral instances
   - `max` must never exceed the DB server's `max_connections` divided by the number of app replicas
   - Alfred writes the pool config as named constants (not magic numbers) and lists them in ARCHITECTURE.md
   - Alfred flags in load test if `acquire_timeout` errors appear — that signals max is too low
6. Hosting: how frontend and backend are served
7. Local dev: exact commands to start everything
8. Environment variables: list all needed, group by service.
   Startup validation rule: the app must validate all required env vars at boot and exit with a clear error if any are missing.
   Pattern (Node): `if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')` — or use zod/envalid/pydantic-settings. CLI, library, and serverless functions may skip if they have no persistent runtime.
9. API conventions — declare once, enforce everywhere. Alfred adds this section to ARCHITECTURE.md:

   **Error response shape** — pick one, never mix:
   ```json
   { "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] } }
   ```
   or RFC 7807 (`application/problem+json`). Declare in ARCHITECTURE.md → API conventions and reference in every OpenAPI error schema via `$ref: '#/components/schemas/Error'`.

   **Pagination strategy** — Alfred decides based on FEATURE_LIST access patterns:
   | Pattern | Use when | Request params | Response shape |
   |---------|----------|----------------|----------------|
   | **Cursor-based** | Large/append-only sets, infinite scroll, real-time feeds | `after: string, limit: int` | `{ data: [], next_cursor: string\|null }` |
   | **Offset-based** | Small/bounded sets, grid with page numbers, admin tables | `page: int, per_page: int` | `{ data: [], total: int, page: int, per_page: int }` |

   Rules:
   - Pick **one** strategy per project — do not mix cursor and offset across endpoints
   - Default `limit`/`per_page`: 20; maximum: 100 — enforce in validation, not caller trust
   - Any GET endpoint returning an array of > 1 item is a list endpoint and **must** paginate
   - Exception: lookup endpoints that return exactly one item (e.g. `GET /users/:id`) — no pagination
   - Alfred declares the chosen strategy in ARCHITECTURE.md → API conventions at architecture phase
   - All list OpenAPI schemas must include the pagination response wrapper

10. Graceful shutdown — only for long-running server processes (Node/Python/Go servers, Docker containers):
   On SIGTERM: stop accepting new requests → drain in-flight (≤30s) → close DB connections → exit 0.
   **Skip for:** serverless (Cloudflare Workers, Vercel Edge, AWS Lambda), CLI tools, libraries — they have no SIGTERM lifecycle.

11. **Feature architecture registry** — mandatory when any PRD has `Architecture class: realtime` or `fan-out`:

```markdown
## Feature architecture registry
| F-id | Class | Peak load | Write path | Read path | ADR | Load test |
| F7 | realtime | 500 concurrent, 50 msg/s | Redis stream → worker → DB | cursor feed + SSE | ADR-004 | tests/load/f7-commentary.js |
| F8 | fan-out | 50k recipients | job queue + push provider | poll status API | ADR-005 | tests/load/f8-broadcast.js |
```

Rules:
- Every hot feature row must have non-empty Write path and Read path before cave PASS
- Sync DB write on every message is **invalid** for fan-out or >20 msg/s sustained — use async pattern or ADR justification
- Optional detail doc: `gothamFiles/docs/features/FN-architecture.md` (≤1 page) — link from registry Notes column
- Hot features need matching ADR when introducing Redis, Kafka, NATS, dedicated WS gateway, or worker tier

12. **INFRA-MANIFEST.yml** — after environment procurement, write `gothamFiles/docs/INFRA-MANIFEST.yml` from NFR capacity + registry (template: `templates/infra-manifest.yml.stub`):
    - App tier replica count (dev/staging/prod)
    - Worker / queue tier (if registry uses async)
    - Redis / message bus (if declared)
    - Staging parity: must simulate event spike row from NFR when `Staging must simulate: Y`

12b. **SCALING-FORECAST.md** — when `devops_required: true`, write `gothamFiles/docs/SCALING-FORECAST.md` from NFR scale + registry (`scaling-forecast.md`, template: `templates/scaling-forecast.md.stub`):
    - Phase 0 = small launch cohort (monolith, no bus)
    - Threshold matrix: Lambda→ECS, Redis, queue, Kafka, monolith→service extraction — each with **Δ $/mo**
    - Bruce alert calendar (when Alfred should warn before pain)
    - Link from ARCHITECTURE § Platform and from future `PLATFORM-OPS.md`

13. Cost / budget estimate (skip for CLI, library, internal tools with no hosting bill):
    - Hosting: [provider + estimated monthly cost at 12-month scale]
    - Database: [plan + estimated cost]
    - Third-party services: [service → cost driver]
    - Alert threshold: [e.g. monthly budget $X; alert at 80%]
    - Cost control: [auto-sleep staging, usage limits, reserved instances]

    Alfred flags hosting choices that are significantly more expensive than the inferred budget from NFR.md.
    Write `gothamFiles/docs/COST-MODEL.md` when `project.devops_required: true` (template: `templates/cost-model.md.stub`).
    Skip cost model when `devops_required: false` (game-native, cli, library without deploy) — note in ARCHITECTURE § Cost: *N/A*.

────────────────────────────────────────
B. gothamFiles/docs/DATABASE.md
────────────────────────────────────────
1. Entity list — name, key fields, types
2. Relationships — FK, one-to-many, many-to-many (text-based ERD)
3. Migration tool choice and strategy
4. Seed data approach for dev and test environments
5. **Data design policy** — Alfred writes (see `engineering-gates.md` §8.4):
   - Default normalized OLTP; denormalize only with ADR + register entry
   - Optimization order: indexes → query shape → cache/read path → denorm
6. Query access patterns — for each entity, list the expected WHERE / ORDER BY columns derived from FEATURE_LIST (e.g. "posts filtered by user_id, sorted by created_at DESC")
7. Indexes — derived from access patterns; use this table:

   | Entity | Columns | Type | Reason |
   |--------|---------|------|--------|
   | users | email | UNIQUE | login lookup |
   | posts | (user_id, created_at) | COMPOSITE | feed query |

   Rules Alfred follows:
   - Every FK column gets an index by default (JOINs and cascade deletes are slow without one)
   - Every column used in a WHERE filter on a list endpoint gets an index
   - Every ORDER BY column on a non-PK column gets an index (or composite with the filter)
   - Full-text search columns: use GIN (Postgres) / FULLTEXT (MySQL) — not a B-tree index
   - Unique constraints double as indexes — do not duplicate
   - **Do not index every column blindly** — only columns with known query patterns from FEATURE_LIST

8. **Integrity rules** — FK on/off delete behavior, soft-delete columns, unique constraints, NOT NULL policy
9. **Denormalization register** — table | columns | reason | sync strategy | ADR link — or *none documented*
10. **Hot path query budget** (optional for lite) — max joins / max rows per endpoint on critical paths

Alfred, flag any cross-module DB queries if arch_pattern = modular-monolith.
Alfred, flag any entity not linked to a feature in FEATURE_LIST.
Alfred, flag any relationship (FK / one-to-many / many-to-many) with **no** matching association F-id in FEATURE_LIST `## Domain associations` and no OUT_OF_SCOPE / OPEN_QUESTION deferral — do not invent silent joins.

────────────────────────────────────────
C. gothamFiles/docs/CICD.md
────────────────────────────────────────
1. CI/CD tool: [GitHub Actions / GitLab CI / CircleCI / etc.]
2. Pipeline stages: lint → type-check → test → **dependency audit** → **secrets scan** → build → [load test on staging] → deploy → **tag release**
3. Environment matrix: dev / staging / prod
4. Secrets management
5. Branch model and deploy triggers:
   - Staging deploy: on every push to `main` (or merge to `staging` branch)
   - Production deploy: on pushed git tag `v*` (or manual workflow dispatch)
   - Alfred writes the pipeline file; Bruce configures repository secrets and pushes the tag
6. Dependency audit in CI: `npm audit --audit-level=high` / `pip-audit` / `cargo audit` — fail pipeline on HIGH/CRITICAL CVE
   Secrets scan in CI: `npx secretlint "**/*"` or `trufflehog git file://.` — fail on any detected secret
7. Deploy executor: exact command or service used to promote the build (e.g. `fly deploy`, `railway up`, `kubectl apply -f k8s/`, `wrangler deploy`, `aws ecs update-service`). Include the environment variables the executor needs.
8. Rollback strategy: how to revert a bad deploy in under 5 minutes (exact commands — not "see docs")
9. **Semantic versioning + git tagging:** on every successful production deploy, CI creates and pushes a git tag:
   `v[major].[minor].[patch]` — major: breaking changes, minor: new features, patch: bug fixes.
   Tag is created automatically from CHANGELOG.md `## [vX.Y.Z]` header; no manual step required.
   **Skip for:** libraries (they tag on npm publish, not deploy) and CLIs with no deployment concept.
10. **Load test gate (when NFR.md has numeric p95 or uptime targets):**
   Run k6 or Artillery smoke load test against staging before prod deploy.
   Fail pipeline if p95 latency exceeds NFR target or error rate > 1%.
   Script location: `tests/load/smoke.js` (k6) or `tests/load/smoke.yml` (Artillery) — Alfred writes the stub now using NFR p95 targets; fill in real endpoint paths at F1 sub-step 3.
   **Skip when:** NFR has no numeric targets (best-effort only) or project.type: cli/library.

────────────────────────────────────────
D. gothamFiles/docs/OBSERVABILITY.md
────────────────────────────────────────
1. Log format: structured JSON — required fields for every log entry (timestamp, level, service, trace_id, message)
2. Log levels: DEBUG / INFO / WARN / ERROR — define when each is used
3. Mandatory log events: auth failures, unhandled errors, slow queries (> [X] ms), external API failures, **connection pool events**:
   - WARN when a request waits > 1 000 ms to acquire a connection (`pool_wait_ms` field)
   - ERROR when acquire timeout fires (pool exhausted — all `max` connections busy)
   - INFO on startup: log the resolved pool config (`{ min, max, idleTimeout }`) so it's visible in logs
4. Error capture tool: [Sentry / Rollbar / Bugsnag / equivalent] — SDK install + init instructions
5. Uptime monitoring: [Betterstack / UptimeRobot / Pingdom / equivalent] — what endpoints to monitor
6. Performance monitoring: [approach or "none for this project"]
7. Per-feature instrumentation rule: every new feature must log its critical path and all error branches
8. If NFR.md has numeric p95/LCP/uptime targets: add ## SLOs table per `engineering-gates.md` §7
9. Health check depth — only when `project.type` has a backend server (api, web-app with backend):
   `GET /health` returns structured JSON:
   ```json
   { "status": "ok", "db": "ok", "uptime_s": 123, "version": "0.1.0" }
   ```
   Add `db: "error"` if DB ping fails → return 503. Add keys per external dependency.
   **Skip for:** frontend-only (static site, SPA with no backend), library, CLI — they have no HTTP health endpoint.

────────────────────────────────────────
E. gothamFiles/docs/DX_SETUP.md
────────────────────────────────────────
1. Linting: tool (ESLint / Ruff / golangci-lint / etc.) + config file location
2. Formatting: tool (Prettier / Black / gofmt / etc.) + config file location
3. Pre-commit hooks: tool (Husky + lint-staged / pre-commit / lefthook) — exact install command
   - Include secrets scan hook: `npx secretlint` or `git-secrets --scan` on every commit
4. Commit conventions: [Conventional Commits / none] — enforced or advisory
5. Editor config: .editorconfig settings (indent style, line endings, charset)
6. IDE setup note: recommended extensions or settings for this stack (one-liner per tool)
7. **Package versions:** target latest stable per library unless Bruce pinned in CONSTRAINTS — verify install commands via **Context7 MCP** (`context7.md`) at F1; list major versions here after scaffold
8. **CSS framework:** document actual config files from Context7 (e.g. Tailwind v4 = CSS `@import` + `@theme`, not `tailwind.config.js` by default)

────────────────────────────────────────
F. gothamFiles/docs/adr/ADR-001-[most-significant-decision].md
────────────────────────────────────────
# ADR-001 — [Decision title]
**Status:** Accepted
**Date:** [today]
**Context:** [Why this decision was needed — 2-3 sentences]
**Decision:** [What was decided — 1 sentence]
**Consequences:** [What becomes easier / what becomes harder]
**Alternatives considered:** [What was not chosen and why]

Write one ADR for the most significant decision this phase.

────────────────────────────────────────
G. gothamFiles/docs/SECURITY.md — template engineering-gates.md §3
H. gothamFiles/docs/TEST_STRATEGY.md — template engineering-gates.md §4

────────────────────────────────────────
Alfred, flag anything contradicting NFR.md.
Only design for features in FEATURE_LIST — no extra tables or routes.
Done when every PRD feature maps to at least one route or screen.

Update project-status.yml:
- architecture.status: done
- architecture.database_doc: true
- architecture.cicd_doc: true
- architecture.observability_doc: true
- architecture.dx_setup_doc: true
- architecture.security_doc: true
- architecture.test_strategy_doc: true
- architecture.stack_decided: true
- architecture.adr_count: 1
```

---

### Skill procurement (mandatory — before F1)

*"Master Bruce, I shall procure the specialist manuals for our stack — one authority per discipline, no conflicting tomes."*

**Read first:** `skill-procurement.md` + `gothamFiles/.gate/skill-procurement-plan.md` (Fox-generated when CONSTRAINTS exist).

```
Alfred skills

Read @gothamFiles/docs/ARCHITECTURE.md @gothamFiles/docs/DATABASE.md @gothamFiles/docs/CONSTRAINTS.md @project-status.yml
Read find-skills: ~/.agents/skills/find-skills/SKILL.md (or npx skills add vercel-labs/skills@find-skills -g -y)

For each layer matching project.stack AND design stack (frontend, backend, database, testing, performance, process, design, design_craft, accessibility):
- **Use Bruce's declared stack from CONSTRAINTS.md / project-status.yml** — do not substitute frameworks Bruce already ruled out
- **Mandatory `npx skills find` queries** (run every query; do not skip or guess from memory):
  - frontend: `react` (+ `[css framework]` if declared, e.g. `tailwind`)
  - backend: `[framework]` (e.g. `hono`, `express`)
  - database: `[orm]` (e.g. `drizzle`, `prisma`)
  - testing: `vitest` or `jest` per CONSTRAINTS
  - performance: `web vitals`
  - process: `tdd`
  - design: `ui-ux-pro-max` — default primary: `nextlevelbuilder/ui-ux-pro-max-skill@ui-ux-pro-max`
  - design_craft: `impeccable` — default primary: `pbakaus/impeccable@impeccable`
  - accessibility: `wcag` — default primary: `wshobson/agents@wcag-audit-patterns`
- **React projects:** frontend layer MUST be a React skill (e.g. `vercel-labs/agent-skills@vercel-react-best-practices`) unless Bruce names another in the manifest approval step
1. npx skills find [query] — follow find-skills verify steps (installs, trusted source)
2. Pick ONE primary skill per layer — resolve overlaps, log drops in conflicts_resolved
3. Present manifest table to Bruce — package, installs, why chosen (include design + design_craft + accessibility rows)
4. Wait for Bruce approval before installing

After approval:
5. npx skills add [package] -y for each layer → .agents/skills/
6. Write gothamFiles/docs/SKILL-MANIFEST.yml (template: .cursor/skills/alfred/templates/skill-manifest.yml.stub)
7. Read each installed SKILL.md once
8. Create .agents/skills/[project-name]/SKILL.md — distil non-negotiable rules + paths (see reference.md)
9. Update project-status.yml:
   - skill_manifest.status: approved
   - architecture.skill_manifest: true
   - architecture.project_skill: true
   - skill_manifest.project_skill_path: .agents/skills/[project-name]/SKILL.md

Alfred, do not start feature_loop until skill_manifest.status: approved.
```

---

### Environment procurement (mandatory — after skill manifest)

*"Master Bruce, the specialists are briefed. I shall now survey the cave's instruments — MCP servers, plugins, hooks, and the commands the Bat-Loop requires."*

**Read first:** `environment-procurement.md` + `gothamFiles/.gate/environment-procurement-plan.md` (Fox-generated when skill manifest approved).

```
Alfred environment

Read @gothamFiles/docs/SKILL-MANIFEST.yml @gothamFiles/.gate/environment-procurement-plan.md @project-status.yml
Read environment-procurement.md

Run: node scripts/alfred-fox.mjs --environment-scan --json

Present table to Bruce — MCP, plugins, rules, hooks, commands, CLI:
- required vs optional
- install: alfred | bruce_manual | alfred_on_approval
- detected MCPs from workspace scan (if any)

Wait for Bruce: *proceed* / *install* / *skip [id]*

After proceed:
1. node .cursor/skills/alfred/install.mjs --install (idempotent — rules, hooks, scripts)
2. tier 3 git hooks ONLY if Bruce asked: node scripts/alfred-hooks.mjs install
3. Document bruce_manual steps for each MCP/plugin — Bruce confirms when done
4. Write gothamFiles/docs/ENVIRONMENT-MANIFEST.yml (template: templates/environment-manifest.yml.stub)
5. Update project-status.yml:
   - environment_manifest.status: approved
   - phases.architecture.environment_manifest: true

Alfred, do not pass cave inspection until environment_manifest.status: approved.
```

---

### Project skill (distilled from manifest)

```
Alfred, read @gothamFiles/docs/SKILL-MANIFEST.yml @gothamFiles/docs/ARCHITECTURE.md @gothamFiles/docs/DX_SETUP.md

Distil .agents/skills/[project-name]/SKILL.md from manifest layer skills — index + rules, not a replacement.
Set architecture.project_skill: true if not already set.
```

---

### Writing additional ADRs

```
Alfred, write gothamFiles/docs/adr/ADR-[NNN]-[title].md for this decision:
Decision made: [what was decided]
Context: [why it came up]
Alternatives: [what else was considered]

Update project-status.yml architecture.adr_count.
Add to project-status.yml decisions[] with adr: path.
```

---

## Tower review at architecture lock (optional — once)

Before cave inspection, Alfred may offer once (`tower-review.md` **technical** mode):

*"Shall I ask Barbara for a Tower review before we lock the architecture?"*

Bruce yes → restate → Barbara + Tim duo → kill criteria + compromises on pattern, hot paths, and ADR-001 subject → persist to ADR `## Tower review` + `tower-review.json`. Split on irreversible pattern → Bruce decides before cave PASS. Skip → proceed to cave inspection.

Per-feature hot paths should already have been grilled in PRD phase; do not re-run full Tower for every F-id here unless registry still has TBD write paths.

---

## Cave inspection (readiness gate — before feature_loop)

*"The cave inspection, Master Bruce. No feature loops until the blueprints align."*

Read `engineering-gates.md` §6 for blast-radius review.

```
Alfred cave inspection

Read: FEATURE_LIST, NFR, all PRDs, ARCHITECTURE, DATABASE, SECURITY, TEST_STRATEGY, project-status.yml

Check:
1. Every F-id has PRD with binary ACs and filled security section
2. NFR.md has no blank critical fields
3. High-risk features flagged for spike
4. Every PRD feature maps to architecture (routes/tables/screens planned)
5. Oracle track: compliance flags addressed in plan
6. skill_manifest.status: approved · SKILL-MANIFEST.yml · project skill
7. SECURITY.md + TEST_STRATEGY.md exist · stack_decided: true
8. Blast-radius review (§6): list 3–5 tagged items → Bruce acknowledges → arch_review: pass
9. Cross-PRD conflict scan (§8): run when 2+ PRDs exist → write PRD-CONFLICTS.md → any HIGH blocks PASS

Run Gatekeeper (mechanical — Bruce does not skip):
  node scripts/alfred-gate.mjs --cave --write-cave

Verdict: PASS | CONCERNS | FAIL (from Gatekeeper output)
Update project-status.yml architecture.cave_inspection to pass | concerns | fail

FAIL → do not start feature_loop until resolved.
CONCERNS → Bruce decides; Alfred recommends fixing before build.
PASS → proceed to design_system or feature_loop.
Print Bat-computer next step.
```

---

