# Alfred — architecture phase

> Shard loaded by Fox preflight — not full playbook-new.md.
> Bruce never reads this; Alfred loads one shard per phase.

---

## PHASE: architecture

*"Going straight to code without a blueprint, Master Bruce? Even the Batcave had schematics."*

Read `engineering-gates.md` Â§2â€“Â§4 and Â§7 before writing.

**Don gate (Â§2):** if stack not in `CONSTRAINTS.md` / `project.stack` â†’ summon Don first; set `stack_decided: true`.

**Files produced:**
- `gothamFiles/docs/ARCHITECTURE.md`
- `gothamFiles/docs/DATABASE.md` â† mandatory
- `gothamFiles/docs/CICD.md` â† mandatory
- `gothamFiles/docs/OBSERVABILITY.md` â† mandatory (+ SLO table if NFR has numeric targets â€” Â§7)
- `gothamFiles/docs/DX_SETUP.md` â† mandatory
- `gothamFiles/docs/SECURITY.md` â† mandatory (Â§3)
- `gothamFiles/docs/TEST_STRATEGY.md` â† mandatory (Â§4)
- `gothamFiles/docs/adr/ADR-001-[decision].md` â† first ADR

---

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md @gothamFiles/docs/CONSTRAINTS.md @gothamFiles/docs/NFR.md @.cursor/skills/alfred/engineering-gates.md and all @gothamFiles/docs/features/

If stack not declared: run Don gate (engineering-gates.md Â§2) first.

Write files Aâ€“H:

â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
A. gothamFiles/docs/ARCHITECTURE.md
â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
1. Architecture pattern: state [Monolith / Modular Monolith] from NFR.md. One sentence justification.
2. Folder structure â€” tree (monorepo or separate apps)
3. Frontend: framework, routing, state management
   If NFR.md i18n = Y: include string library choice and locale routing strategy.
4. Backend: framework, route groupings, auth middleware
5. Database: tool choice, connection pool configuration.
   Alfred declares the pool at architecture â€” never leaves library defaults undocumented:

   | Setting | Recommended starting point | Notes |
   |---------|---------------------------|-------|
   | `min` | 2 | Keep warm connections alive |
   | `max` | 10 | Starting point â€” raise after load test if pool-wait appears in logs |
   | `idleTimeoutMillis` | 30 000 ms | Release idle connections back to DB |
   | `acquireTimeoutMillis` | 5 000 ms | Fail fast if pool exhausted â€” do not queue forever |
   | `connectionTimeoutMillis` | 3 000 ms | Fail fast on DB unreachable |

   Rules:
   - Serverless (Lambda, Workers, Vercel Edge): use a connection pooler (PgBouncer, Neon, Supabase pooler) â€” direct pools don't work with ephemeral instances
   - `max` must never exceed the DB server's `max_connections` divided by the number of app replicas
   - Alfred writes the pool config as named constants (not magic numbers) and lists them in ARCHITECTURE.md
   - Alfred flags in load test if `acquire_timeout` errors appear â€” that signals max is too low
6. Hosting: how frontend and backend are served
7. Local dev: exact commands to start everything
8. Environment variables: list all needed, group by service.
   Startup validation rule: the app must validate all required env vars at boot and exit with a clear error if any are missing.
   Pattern (Node): `if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')` â€” or use zod/envalid/pydantic-settings. CLI, library, and serverless functions may skip if they have no persistent runtime.
9. API conventions â€” declare once, enforce everywhere. Alfred adds this section to ARCHITECTURE.md:

   **Error response shape** â€” pick one, never mix:
   ```json
   { "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] } }
   ```
   or RFC 7807 (`application/problem+json`). Declare in ARCHITECTURE.md â†’ API conventions and reference in every OpenAPI error schema via `$ref: '#/components/schemas/Error'`.

   **Pagination strategy** â€” Alfred decides based on FEATURE_LIST access patterns:
   | Pattern | Use when | Request params | Response shape |
   |---------|----------|----------------|----------------|
   | **Cursor-based** | Large/append-only sets, infinite scroll, real-time feeds | `after: string, limit: int` | `{ data: [], next_cursor: string\|null }` |
   | **Offset-based** | Small/bounded sets, grid with page numbers, admin tables | `page: int, per_page: int` | `{ data: [], total: int, page: int, per_page: int }` |

   Rules:
   - Pick **one** strategy per project â€” do not mix cursor and offset across endpoints
   - Default `limit`/`per_page`: 20; maximum: 100 â€” enforce in validation, not caller trust
   - Any GET endpoint returning an array of > 1 item is a list endpoint and **must** paginate
   - Exception: lookup endpoints that return exactly one item (e.g. `GET /users/:id`) â€” no pagination
   - Alfred declares the chosen strategy in ARCHITECTURE.md â†’ API conventions at architecture phase
   - All list OpenAPI schemas must include the pagination response wrapper

10. Graceful shutdown â€” only for long-running server processes (Node/Python/Go servers, Docker containers):
   On SIGTERM: stop accepting new requests â†’ drain in-flight (â‰¤30s) â†’ close DB connections â†’ exit 0.
   **Skip for:** serverless (Cloudflare Workers, Vercel Edge, AWS Lambda), CLI tools, libraries â€” they have no SIGTERM lifecycle.

â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
B. gothamFiles/docs/DATABASE.md
â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
1. Entity list â€” name, key fields, types
2. Relationships â€” FK, one-to-many, many-to-many (text-based ERD)
3. Migration tool choice and strategy
4. Seed data approach for dev and test environments
5. Query access patterns â€” for each entity, list the expected WHERE / ORDER BY columns derived from FEATURE_LIST (e.g. "posts filtered by user_id, sorted by created_at DESC")
6. Indexes â€” derived from access patterns; use this table:

   | Entity | Columns | Type | Reason |
   |--------|---------|------|--------|
   | users | email | UNIQUE | login lookup |
   | posts | (user_id, created_at) | COMPOSITE | feed query |

   Rules Alfred follows:
   - Every FK column gets an index by default (JOINs and cascade deletes are slow without one)
   - Every column used in a WHERE filter on a list endpoint gets an index
   - Every ORDER BY column on a non-PK column gets an index (or composite with the filter)
   - Full-text search columns: use GIN (Postgres) / FULLTEXT (MySQL) â€” not a B-tree index
   - Unique constraints double as indexes â€” do not duplicate
   - **Do not index every column blindly** â€” only columns with known query patterns from FEATURE_LIST

Alfred, flag any cross-module DB queries if arch_pattern = modular-monolith.
Alfred, flag any entity not linked to a feature in FEATURE_LIST.

â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
C. gothamFiles/docs/CICD.md
â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
1. CI/CD tool: [GitHub Actions / GitLab CI / CircleCI / etc.]
2. Pipeline stages: lint â†’ type-check â†’ test â†’ **dependency audit** â†’ **secrets scan** â†’ build â†’ [load test on staging] â†’ deploy â†’ **tag release**
3. Environment matrix: dev / staging / prod
4. Secrets management
5. Branch model and deploy triggers
6. Dependency audit in CI: `npm audit --audit-level=high` / `pip-audit` / `cargo audit` â€” fail pipeline on HIGH/CRITICAL CVE
   Secrets scan in CI: `npx secretlint "**/*"` or `trufflehog git file://.` â€” fail on any detected secret
7. Rollback strategy: how to revert a bad deploy in under 5 minutes (exact commands â€” not "see docs")
8. **Semantic versioning + git tagging:** on every successful production deploy, CI creates and pushes a git tag:
   `v[major].[minor].[patch]` â€” major: breaking changes, minor: new features, patch: bug fixes.
   Tag is created automatically from CHANGELOG.md `## [vX.Y.Z]` header; no manual step required.
   **Skip for:** libraries (they tag on npm publish, not deploy) and CLIs with no deployment concept.
9. **Load test gate (when NFR.md has numeric p95 or uptime targets):**
   Run k6 or Artillery smoke load test against staging before prod deploy.
   Fail pipeline if p95 latency exceeds NFR target or error rate > 1%.
   Script location: `tests/load/smoke.js` (k6) or `tests/load/smoke.yml` (Artillery) â€” Alfred writes the stub now using NFR p95 targets; fill in real endpoint paths at F1 sub-step 3.
   **Skip when:** NFR has no numeric targets (best-effort only) or project.type: cli/library.

â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
D. gothamFiles/docs/OBSERVABILITY.md
â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
1. Log format: structured JSON â€” required fields for every log entry (timestamp, level, service, trace_id, message)
2. Log levels: DEBUG / INFO / WARN / ERROR â€” define when each is used
3. Mandatory log events: auth failures, unhandled errors, slow queries (> [X] ms), external API failures, **connection pool events**:
   - WARN when a request waits > 1 000 ms to acquire a connection (`pool_wait_ms` field)
   - ERROR when acquire timeout fires (pool exhausted â€” all `max` connections busy)
   - INFO on startup: log the resolved pool config (`{ min, max, idleTimeout }`) so it's visible in logs
4. Error capture tool: [Sentry / Rollbar / Bugsnag / equivalent] â€” SDK install + init instructions
5. Uptime monitoring: [Betterstack / UptimeRobot / Pingdom / equivalent] â€” what endpoints to monitor
6. Performance monitoring: [approach or "none for this project"]
7. Per-feature instrumentation rule: every new feature must log its critical path and all error branches
8. If NFR.md has numeric p95/LCP/uptime targets: add ## SLOs table per `engineering-gates.md` Â§7
9. Health check depth â€” only when `project.type` has a backend server (api, web-app with backend):
   `GET /health` returns structured JSON:
   ```json
   { "status": "ok", "db": "ok", "uptime_s": 123, "version": "0.1.0" }
   ```
   Add `db: "error"` if DB ping fails â†’ return 503. Add keys per external dependency.
   **Skip for:** frontend-only (static site, SPA with no backend), library, CLI â€” they have no HTTP health endpoint.

â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
E. gothamFiles/docs/DX_SETUP.md
â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
1. Linting: tool (ESLint / Ruff / golangci-lint / etc.) + config file location
2. Formatting: tool (Prettier / Black / gofmt / etc.) + config file location
3. Pre-commit hooks: tool (Husky + lint-staged / pre-commit / lefthook) â€” exact install command
   - Include secrets scan hook: `npx secretlint` or `git-secrets --scan` on every commit
4. Commit conventions: [Conventional Commits / none] â€” enforced or advisory
5. Editor config: .editorconfig settings (indent style, line endings, charset)
6. IDE setup note: recommended extensions or settings for this stack (one-liner per tool)
7. **Package versions:** target latest stable per library unless Bruce pinned in CONSTRAINTS â€” verify install commands via **Context7 MCP** (`context7.md`) at F1; list major versions here after scaffold
8. **CSS framework:** document actual config files from Context7 (e.g. Tailwind v4 = CSS `@import` + `@theme`, not `tailwind.config.js` by default)

â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
F. gothamFiles/docs/adr/ADR-001-[most-significant-decision].md
â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# ADR-001 â€” [Decision title]
**Status:** Accepted
**Date:** [today]
**Context:** [Why this decision was needed â€” 2-3 sentences]
**Decision:** [What was decided â€” 1 sentence]
**Consequences:** [What becomes easier / what becomes harder]
**Alternatives considered:** [What was not chosen and why]

Write one ADR for the most significant decision this phase.

â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
G. gothamFiles/docs/SECURITY.md â€” template engineering-gates.md Â§3
H. gothamFiles/docs/TEST_STRATEGY.md â€” template engineering-gates.md Â§4

â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
Alfred, flag anything contradicting NFR.md.
Only design for features in FEATURE_LIST â€” no extra tables or routes.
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

### Skill procurement (mandatory â€” before F1)

*"Master Bruce, I shall procure the specialist manuals for our stack â€” one authority per discipline, no conflicting tomes."*

**Read first:** `skill-procurement.md` + `gothamFiles/.gate/skill-procurement-plan.md` (Fox-generated when CONSTRAINTS exist).

```
Alfred skills

Read @gothamFiles/docs/ARCHITECTURE.md @gothamFiles/docs/DATABASE.md @gothamFiles/docs/CONSTRAINTS.md @project-status.yml
Read find-skills: ~/.agents/skills/find-skills/SKILL.md (or npx skills add vercel-labs/skills@find-skills -g -y)

For each layer matching project.stack AND design stack (frontend, backend, database, testing, performance, process, design, design_craft, accessibility):
- **Use Bruce's declared stack from CONSTRAINTS.md / project-status.yml** â€” do not substitute frameworks Bruce already ruled out
- **Mandatory `npx skills find` queries** (run every query; do not skip or guess from memory):
  - frontend: `react` (+ `[css framework]` if declared, e.g. `tailwind`)
  - backend: `[framework]` (e.g. `hono`, `express`)
  - database: `[orm]` (e.g. `drizzle`, `prisma`)
  - testing: `vitest` or `jest` per CONSTRAINTS
  - performance: `web vitals`
  - process: `tdd`
  - design: `ui-ux-pro-max` â€” default primary: `nextlevelbuilder/ui-ux-pro-max-skill@ui-ux-pro-max`
  - design_craft: `impeccable` â€” default primary: `pbakaus/impeccable@impeccable`
  - accessibility: `wcag` â€” default primary: `wshobson/agents@wcag-audit-patterns`
- **React projects:** frontend layer MUST be a React skill (e.g. `vercel-labs/agent-skills@vercel-react-best-practices`) unless Bruce names another in the manifest approval step
1. npx skills find [query] â€” follow find-skills verify steps (installs, trusted source)
2. Pick ONE primary skill per layer â€” resolve overlaps, log drops in conflicts_resolved
3. Present manifest table to Bruce â€” package, installs, why chosen (include design + design_craft + accessibility rows)
4. Wait for Bruce approval before installing

After approval:
5. npx skills add [package] -y for each layer â†’ .agents/skills/
6. Write gothamFiles/docs/SKILL-MANIFEST.yml (template: .cursor/skills/alfred/templates/skill-manifest.yml.stub)
7. Read each installed SKILL.md once
8. Create .agents/skills/[project-name]/SKILL.md â€” distil non-negotiable rules + paths (see reference.md)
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

Distil .agents/skills/[project-name]/SKILL.md from manifest layer skills â€” index + rules, not a replacement.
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

## Cave inspection (readiness gate â€” before feature_loop)

*"The cave inspection, Master Bruce. No feature loops until the blueprints align."*

Read `engineering-gates.md` Â§6 for blast-radius review.

```
Alfred cave inspection

Read: FEATURE_LIST, NFR, all PRDs, ARCHITECTURE, DATABASE, SECURITY, TEST_STRATEGY, project-status.yml

Check:
1. Every F-id has PRD with binary ACs and filled security section
2. NFR.md has no blank critical fields
3. High-risk features flagged for spike
4. Every PRD feature maps to architecture (routes/tables/screens planned)
5. Oracle track: compliance flags addressed in plan
6. skill_manifest.status: approved Â· SKILL-MANIFEST.yml Â· project skill
7. SECURITY.md + TEST_STRATEGY.md exist Â· stack_decided: true
8. Blast-radius review (Â§6): list 3â€“5 tagged items â†’ Bruce acknowledges â†’ arch_review: pass
9. Cross-PRD conflict scan (Â§8): run when 2+ PRDs exist â†’ write PRD-CONFLICTS.md â†’ any HIGH blocks PASS

Run Gatekeeper (mechanical â€” Bruce does not skip):
  node scripts/alfred-gate.mjs --cave --write-cave

Verdict: PASS | CONCERNS | FAIL (from Gatekeeper output)
Update project-status.yml architecture.cave_inspection to pass | concerns | fail

FAIL â†’ do not start feature_loop until resolved.
CONCERNS â†’ Bruce decides; Alfred recommends fixing before build.
PASS â†’ proceed to design_system or feature_loop.
Print Bat-computer next step.
```

---

