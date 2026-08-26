# Alfred — Engineering gates (load on demand)

> Read only at **discovery** (feasibility), **architecture**, **cave inspection**, or **sub-step 1/2/3/5**.
> Token rule: do not load in feature build loops unless a specific gate section is needed.

---

## 1. Feasibility (discovery — vague brief only)

**When:** `track: gotham` AND gap scan cannot name v1 problem/users. **Skip** for bat-signal and clear briefs.

**File:** `gothamFiles/docs/FEASIBILITY.md` (≤40 lines)

```markdown
# Feasibility
**Verdict:** proceed | pivot | kill
**Problem:** [one sentence]
**Users:** [who + why they care]
**Risks:** [top 3 unknowns]
**Decision:** [proceed to FEATURE_LIST / pivot / stop]
```

Set `phases.discovery.feasibility: true`.

---

## 1.1. Durable demo feedback (first rejection — docs before code)

**When:** Bruce's demo feedback changes product behavior, scope, acceptance criteria, a design token/rule, architecture, API/data contracts, security, constraints, or an NFR.

**Gate:** Alfred must classify the change and update the durable source of truth before any code rework:

| Feedback changes | Required source-of-truth update |
|---|---|
| Requirement / scope / AC | Feature PRD; FEATURE_LIST / OUT_OF_SCOPE if scope or ordering changed |
| Design token / visual rule / component contract | DESIGN-TOKENS + token CSS `@theme`; DESIGN_SYSTEM / DESIGN as applicable |
| Architecture / API / data | ADR / ARCHITECTURE / OpenAPI / schema plan as applicable |
| Security / quality / operational constraint | SECURITY / NFR / CONSTRAINTS / TEST_STRATEGY as applicable |
| Implementation defect only | No requirement rewrite; preserve AC and record failing evidence |

Alfred tells Bruce which category was detected and names the artifacts being changed. Then update `project-status.yml` notes, reconcile TRACEABILITY and affected test/design plans, and rerun the earliest invalidated sub-step. **FAIL** if implementation changes begin while durable feedback exists only in chat or `notes[]`.

Fox persists `gothamFiles/.gate/FN-rejections.json` and `FN-docs-reconciled.json`. Product source remains locked until Alfred records the touched PRD/token/ADR/NFR artifacts with `--docs-reconciled --feature FN --artifacts ...`.

This first-rejection gate preserves the decision for future sessions. The counter below remains the escalation mechanism for repeated rejection.

---

## 1.1a. Intent debt (Bat-Loop — demo rejected 2×, escalates at 3×)

**When:** Bruce rejects demo twice for the same F-id (`FN-rejections.json → count >= 2`).

**Fox:** run `--reconcile --feature FN` before any further code sub-steps.

**Alfred:** Receipt `Blocker: intent debt — spec reconcile required`. Do not patch code until PRD/OpenAPI/TRACEABILITY align with Bruce's rejection notes.

**At 2nd rejection (`count >= 2`, before 3×):** Alfred offers Bruce a fork — reconcile touched docs **or** restate acceptance criteria from scratch (PRD rewrite draft). Receipt names both options (`workflow-calibration.md` §16).

**Escalation at 3rd rejection (`FN-rejections.json → count >= 3`):** `--reconcile` alone has already failed to close the gap twice — repeating it a third time is not a fix, it's a loop. Alfred stops proposing spec patches and instead:

1. Sets `features[FN].status: escalated` and Receipt: `Blocker: 3x demo rejection — escalating, not re-patching`.
2. Offers Barbara tower-review (idea mode) on **this feature alone**: *"Master Bruce, F[N] has missed the mark three times — before I try a fourth patch, I'd like Barbara to challenge the PRD itself. Shall I?"*
3. If Bruce declines Barbara: Alfred asks Bruce to restate the feature's acceptance criteria from scratch in his own words (not a yes/no fix) and rewrites the PRD as a new draft rather than amending the old one — `PRD-vN+1` superseding note in `PIVOT-LOG.md`.
4. `--reconcile` is not re-run again for this F-id until either Barbara's review or the from-scratch PRD rewrite completes — prevents a 4th silent auto-patch attempt.

---

## 1.2. Architecture templates (architecture — stack declared)

**When:** `project.stack` is already declared in `CONSTRAINTS.md`.

Instead of writing `SECURITY.md`, `TEST_STRATEGY.md`, and `ARCHITECTURE.md` from blank pages, Alfred **fills stack-specific templates** (gap analysis, not full authoring):

| Document | Template approach |
|---|---|
| `SECURITY.md` | Pre-populate auth model from stack (e.g. JWT for Node/Express, session for Rails) — Alfred fills trust boundaries and threats only |
| `TEST_STRATEGY.md` | Pyramid defaults by project type: web-app → 70/20/10, API → 80/20/0, CLI → 90/10/0 — Alfred adjusts only if NFR overrides |
| `ARCHITECTURE.md` | Stack declared → skip "choose framework" section; fill infra, data flow, env vars only |

**Speed rule:** when all three templates resolve with ≤3 unknown gaps, Alfred writes all three in one turn without a kickoff gate. Kickoff gate applies only when ≥4 gaps remain.

---

## 1.3. API versioning strategy gate (architecture — mandatory for APIs)

**When:** `api` in `delivery_surfaces` OR (`project.type: api` / `web-app` with backend in `delivery_surfaces`).

Alfred must set `project.api_versioning` in `project-status.yml` before the first OpenAPI file is written:

| Strategy | When to choose |
|---|---|
| `none` | Internal tool, single consumer, no external clients |
| `path` (`/v1/`) | Public API, third-party consumers, or breaking changes expected |
| `header` (`Accept-Version: v1`) | Advanced — only when Bruce explicitly requests |

**Default inference:**
- `api` in `delivery_surfaces` (or `project.type: api`) AND NFR mentions external consumers → `path`
- Internal tool only → `none`
- Ambiguous → one question: *"Will external clients consume this API, or is it internal only?"*

**Gatekeeper enforces:** if `project.api_versioning` is unset when the first `fN.yaml` is written → FAIL.

**OpenAPI enforcement:** when strategy is `path`, all `fN.yaml` paths must begin with `/v1/` (or declared version). Alfred flags any path missing the prefix at sub-step 1.

---

## 2. Don gate (architecture — stack not declared)

**When:** `project.stack` empty AND `CONSTRAINTS.md` has no framework/hosting choice.

1. Read `~/.cursor/skills/tech-stack-analyst/SKILL.md` (Don)
2. Score user's choice or 2–3 alternatives; pick one
3. Write `ADR-001` (or next ADR) with alternatives
4. Fill `project.stack` + `CONSTRAINTS.md`
5. Set `architecture.stack_decided: true`

**Skip** when Bruce already declared stack (`concerns-capture.md`).

---

## 3. SECURITY.md (architecture — mandatory)

**File:** `gothamFiles/docs/SECURITY.md` (≤60 lines)

```markdown
# Security Architecture
## Trust boundaries
[browser | API | DB | third-party — one line each]
## Auth model
[how identity works — per NFR.md]
## Top threats
1. [threat] → [mitigation]
2. …
3. …
## Data
PII: [Y/N fields] · Secrets: [where stored] · Encryption: [at rest / in transit]
## Multi-tenant isolation
Only include when NFR.md or CONSTRAINTS.md mentions tenants, organisations, workspaces, or row-level security. Skip for single-tenant and public-access applications.

- Isolation strategy: [row-level security (RLS) | schema-per-tenant | DB-per-tenant]
- RLS rule: every query that touches tenant-owned data MUST filter by `tenant_id` — no cross-tenant leakage possible by design
- Enforcement: auth middleware injects `tenant_id` from JWT/session into request context; application code never trusts a caller-supplied `tenant_id`
- Admin bypass: admin-scoped endpoints must explicitly document the cross-tenant access and log every use

Sub-step 3 enforcement when multi-tenant:
- Every DB query on a tenant-owned entity must include `WHERE tenant_id = :current_tenant`
- Alfred flags any query missing the tenant filter in sub-step 4.5 code review
- Migration must add `tenant_id` column + index on every tenant-owned table

## HTTP security headers
Only include when `web` in `delivery_surfaces` (or type `web-app`) OR the API is browser-consumed (has a frontend client).
Skip for: CLI, library, mobile-backend-only, serverless functions with no browser origin.

- CORS: [allowed origins — never * in production]
- CSP: [Content-Security-Policy — default-src 'self'; script-src 'self']
- HSTS: [Strict-Transport-Security: max-age=31536000]
- X-Frame-Options: [DENY | SAMEORIGIN]
- X-Content-Type-Options: nosniff
- Referrer-Policy: strict-origin-when-cross-origin
Note: set in framework middleware / reverse proxy — not application code.
```

Set `architecture.security_doc: true`.

---

## 4. TEST_STRATEGY.md (architecture — mandatory)

**File:** `gothamFiles/docs/TEST_STRATEGY.md` (≤50 lines)

```markdown
# Test Strategy
## Pyramid
Unit [%] · Integration [%] · E2E [%]

E2E rule (Alfred sets based on delivery surfaces — never assume non-zero):
- `web`, `mobile`, or `desktop` in `delivery_surfaces` with user journeys → E2E 10–20%
- `api` / `cli` / `library` only (no UI surface) → E2E 0%
- E2E 0% = sub-step 2.5 is skipped entirely; do not write E2E tests

## Tools
Unit/Integration: [from CONSTRAINTS]
E2E: [Playwright / Cypress — only when E2E% > 0; otherwise: none]

## Database isolation strategy
(Required when project has a database — choose one)
- [ ] **Transaction rollback** — each test wraps DB ops in a transaction, rolls back after; no persistent state between tests
- [ ] **In-memory / test DB** — dedicated SQLite or Docker DB spun up per test run; wiped between runs
- [ ] **Seed + truncate** — fixed seed data loaded before suite; tables truncated after each test

Alfred enforces the chosen strategy in sub-step 2: test files must implement the declared isolation, not hit the production DB without isolation.

## Rules
- Every AC → row in TRACEABILITY.md before demo
- Auth endpoints: at least one reject-unauthorised test
- E2E = 0%: skip sub-step 2.5 — Alfred does not create E2E tests
- DB isolation strategy required — Alfred flags any test file that hits DB without implementing the declared strategy

## Perf
[none | k6/Artillery when NFR has numeric p95/uptime — mandatory at milestone debrief]
```

Set `architecture.test_strategy_doc: true`.

---

## 4.1. DX_SETUP verify commands (polyglot — mandatory when no package.json)

**When:** `project.type` is not Node-only OR repo has no `package.json` scripts.

Add to `gothamFiles/docs/DX_SETUP.md`:

```markdown
## Verify commands
- lint: yarn lint
- typecheck: yarn typecheck
- test: yarn test
```

Fox/Gatekeeper `--verify` runs these shell commands instead of `package.json` scripts. Node repos with `package.json` may omit this section — yarn/npm/pnpm is auto-detected from lockfile.

---

## 5. TRACEABILITY.md (living — sub-step 2 onward)

**File:** `gothamFiles/docs/TRACEABILITY.md`

```markdown
# Traceability
| F | AC | Test | OpenAPI |
| F1 | 1. User can log in | tests/auth/login.test.ts | POST /auth/login |
```

- Create file at first feature sub-step 2; append rows per AC
- Before `demo_approved`: every AC in PRD has a row

---

## 6. Architecture blast-radius review (before cave PASS)

After SECURITY + TEST_STRATEGY exist, Alfred lists **3–5** high-blast items from ARCHITECTURE + DATABASE + SECURITY:

Tag: `[auth]` `[schema]` `[billing]` `[public-api]` `[multi-tenant]`

Bruce acknowledges or revises → set `architecture.arch_review: pass`.

Gatekeeper blocks cave PASS until `arch_review: pass`.

---

## 7. SLO wiring + alert stubs (OBSERVABILITY — when NFR has numbers)

**Trigger:** NFR.md has concrete `p95`, `LCP`, or uptime `%` (not "best-effort" only).

Add to `OBSERVABILITY.md`:

```markdown
## SLOs
| Metric | SLI | SLO | Alert threshold |
| API p95 | route latency | < X ms | > X ms for 5m |
| Uptime | health check | Y% | below Y for 2m |

## Alert rule stubs
<!-- Copy these into your alerting platform. Replace placeholders. -->

### API p95 latency (Datadog / Grafana / CloudWatch)
# Datadog monitor JSON stub:
# { "name": "API p95 > Xms", "type": "metric alert",
#   "query": "percentile(last_5m):p95:trace.express.request > X",
#   "message": "@slack-alerts p95 exceeded SLO" }

### Uptime (generic)
# Healthcheck endpoint: GET /health → 200 within 3s
# Alert: >2 consecutive failures in 2m window → page on-call
```

**Alfred rule:** alert stubs are written at sub-step 3.5 alongside log wiring — not deferred to production readiness.

Perf sub-step 5.5 is **mandatory** at milestone debrief when this section exists.

---

## 7.1. `.env.example` gate (cave inspection — mandatory)

**When:** `api` in `delivery_surfaces` OR hosted backend required AND any features are in `feature_loop` status.

Before `feature_loop` begins, Fox checks:

1. `.env.example` exists at repo root
2. Every env var referenced in `ARCHITECTURE.md → Environment variables` has a corresponding entry in `.env.example`
3. No real secret values are present in `.env.example` (scan for patterns: `sk_live_`, `-----BEGIN`, 32+ char hex strings)

| Verdict | Condition |
|---|---|
| PASS | File exists, all vars present, no real secrets |
| CONCERNS | File exists but missing vars declared in ARCHITECTURE.md |
| FAIL | File missing OR real secret detected |

Cave inspection blocks on FAIL. CONCERNS blocks unless Bruce acknowledges.

---

## 7.2. Repo-wide secret scan (cave inspection + pre-commit — mandatory)

**When:** Every cave inspection, and every commit when tier 3 git hooks are installed. Not limited to `.env.example` — this scans tracked source files and staged diffs.

**Tool priority (Fox auto-detects):**
1. `gitleaks detect --source . --no-git -v` (or `gitleaks protect --staged` pre-commit) — preferred
2. `trufflehog filesystem . --only-verified` — fallback if gitleaks unavailable
3. Regex fallback (same patterns as gate 7.1: `sk_live_`, `-----BEGIN`, AWS `AKIA[0-9A-Z]{16}`, 32+ char hex/base64 assigned to a var named `key`/`secret`/`token`/`password`) scoped to tracked files, excluding `node_modules`, `.git`, lockfiles

```bash
gitleaks detect --source . --no-git -v --report-path gothamFiles/.gate/secret-scan.json
```

| Verdict | Condition |
|---|---|
| PASS | No verified secret found |
| FAIL | Any verified secret in tracked source (not `.env.example`, not test fixtures explicitly marked fake) | Hard block cave PASS and commit (tier 3) |
| CONCERNS | Unverified/possible match (e.g. high-entropy string with no clear provider signature) | Bruce confirms false positive or rotates the credential |
| No tool found | WARN once; log `secret_scan: skipped — no tool`; regex fallback still runs |

**Alfred on FAIL:** *"Fox found a live secret in `[file:line]` — this must be rotated and removed from history, not just deleted from the current file. Shall I strip it and add the pattern to `.gitignore`/`.env.example` guidance?"* Never paste the secret value itself, even in the receipt.

Set `security.secret_scan_clean: true` in yaml after PASS or acknowledged CONCERNS.

---

## 7.3. Deployable app gate (cave inspection — web-app / api)

**When:** `web` or `api` in `delivery_surfaces`, OR `project.type` is `web-app`, `api`, or `mobile-backend`, OR `CICD.md` mentions Docker/Kubernetes/deploy.

Fox checks at `--cave`:

| Check | CONCERNS (soft) | FAIL (`enforcement = strict`) |
|---|---|---|
| `Dockerfile` or `docker-compose.yml` at repo root | missing | missing |
| `GET /health` (or `/healthz`) in OpenAPI or source | missing | missing |

Skip for `cli`, `library`, and internal tools with no deployment path.

---

## 7.4. post_ship Solstice gate (Fox — mandatory when `post_ship_requires_solstice = true`)

**When:** `current_phase: post_ship` OR `phases.post_ship.status` is `in_progress` / `done`.

| Verdict | Condition |
|---|---|
| FAIL | `PRODUCTION-READINESS.md` missing |
| FAIL | `production_readiness.solstice_report` not true |
| FAIL | Critical gaps in report and `production_readiness.risk_accepted` not true |
| CONCERNS | Debrief not delivered (`debrief_delivered: false`) |
| CONCERNS | Critical gaps remain but `risk_accepted: true` (Bruce accepted risk) |

Bruce override: set `production_readiness.risk_accepted: true` in yaml after reviewing critical gaps — logged, not silent.

---

## 7.5. Incremental cave inspection

**When:** `cave_inspection` has previously passed AND only a subset of `project-status.yml` changed.

Fox `--cave` compares the current yaml diff against `gothamFiles/.gate/cave-last.json`:

- Sections with no yaml change since last cave PASS → **skip** (mark `cached`)
- Only re-check sections whose flags changed
- Report: `Cave: N sections re-checked · M cached · verdict PASS|FAIL`

**Incremental cave (implemented):** Fox `--cave` skips unchanged yaml when last PASS fingerprint matches. Force full patrol: `--cave --full-cave`.

---

## 8. Cross-PRD conflict detection (cave inspection — mandatory)

**When:** cave inspection (`--cave`) AND 2+ PRDs exist.

Alfred scans all `gothamFiles/docs/features/FN-*.md` and reports conflicts before feature loops begin:

| Check | Rule |
|-------|------|
| **Duplicate routes** | Same HTTP method + path in 2+ OpenAPI files or PRD descriptions |
| **Schema conflicts** | Same entity defined with different fields in DATABASE.md vs PRD edge cases |
| **Shared component clash** | Same component name mapped to different ACs in 2+ PRDs |
| **Auth scope overlap** | Two features claiming the same role with contradictory access rules |
| **Dependency order** | Feature B requires Feature A's entity but A is later in build order |

Output: `gothamFiles/docs/PRD-CONFLICTS.md` — list only; do not auto-resolve.

```markdown
# PRD Conflict Report
| Conflict | F-ids | Detail | Severity |
| Duplicate route | F2, F4 | POST /users in both | HIGH |
```

Severity: `HIGH` (blocks cave PASS) · `WARN` (flag, Bruce decides).

Set `architecture.prd_conflicts_checked: true` in yaml. Gate blocks `cave_inspection: pass` on any HIGH severity.

---

## 8.1. Capacity profile gate (discovery → architecture)

**When:** FEATURE_LIST or PRD corpus matches live/realtime/broadcast/chat/commentary/WebSocket/fan-out (Fox `REALTIME_ARCH` scan).

| Check | Rule |
|-------|------|
| NFR ## Capacity profile | Section exists with normal + event spike rows |
| Peak concurrent | Non-blank; not `[answer]` / TBD |
| Hot-path write rate | Stated in NFR Scale or Capacity table |
| Discovery signals | FEATURE_LIST ## Feature architecture signals lists each hot F-id |

**Alfred:** use `AskQuestion` for `peak_concurrent` and `hot_write_rate` when UNKNOWN (`adaptive-interview.md`).

Gatekeeper FAIL at `--clarify` (pre-PRD) and `--cave` when hot features exist and capacity profile incomplete.

Set `phases.discovery.architecture_signals: done` when signals section complete or Fox confirms no hot features.

**Small-scale defer (`workflow-calibration.md` §8):** when Bruce explicitly caps scale (e.g. ≤50 concurrent, internal-only), Alfred may defer fan-out registry spike to `OPEN_QUESTIONS.md` + ADR stub — capacity profile and write/read path documentation still required before cave PASS.

---

## 8.2. Feature architecture registry gate (architecture → cave)

**When:** Any non-F1 PRD has `Architecture class: realtime` or `fan-out`.

| Check | Rule |
|-------|------|
| ARCHITECTURE.md ## Feature architecture registry | Table exists; row per hot F-id |
| Write path / Read path | Non-empty; not `TBD` unless spike scheduled |
| Sync DB flood | Registry must not plan synchronous DB INSERT per message for fan-out or >20 msg/s — FAIL unless ADR justifies |
| ADR | Each messaging/cache/worker decision has `adr/ADR-NNN-*.md` |
| Load test stub | `tests/load/fN-*.js` or `.yml` referenced in registry Load test column |
| INFRA-MANIFEST.yml | Exists when registry uses Redis, queue, worker tier, or message bus |
| PRD sections | ## Architecture class + ## Non-functional filled for each hot feature |

Optional: `gothamFiles/docs/features/FN-architecture.md` (≤1 page) per hot feature.

Set `architecture.feature_registry: true` in yaml after PASS.

Gatekeeper blocks `cave_inspection: pass` on FAIL.

---

## 8.3. Per-feature architecture grill (PRD phase — Alfred)

**When:** Writing PRD for F-id with `architecture_class: realtime` or `fan-out`.

After edge-case harvest (Category 9 included):

1. Fill PRD ## Architecture class + ## Non-functional
2. If write path unknown → `risk: high`, spike flag, OPEN_QUESTION
3. Offer Barbara per-feature tower review once (`tower-review.md`)
4. Receipt: architecture grill summary per hot feature

Fox `--clarify` after PRD phase checks PRD architecture sections via `scanPrdArchitectureClassGaps`.

---

## 8.4. Data architecture gate (cave inspection — when project has a database)

**When:** `project.stack.database` is set OR CONSTRAINTS mentions an ORM/DB AND `delivery_surfaces` is not client-only (`cli` / `library` with no persistence).

**Skip separate `DATABASE.md` checks when:** `project.ceremony_tier: lite` — data sections may live under `ARCHITECTURE.md` § Database; Fox validates the combined doc instead.

| Check | Rule |
|-------|------|
| `DATABASE.md` (or lite: ARCHITECTURE § Database) | Entity list, relationships, migration tool, access patterns, index table, data design policy, integrity rules, denormalization register |
| Index coverage | Every list-endpoint filter/sort column in access patterns has a row in the index table |
| Denormalization | Any denormalized column listed in register with sync strategy — or register explicitly says *none* |
| Pagination | `ARCHITECTURE.md` → API conventions declares cursor **or** offset (not mixed) |
| Hot features | Registry write/read paths non-empty when `architecture_class: realtime` \| `fan-out` |
| Multi-tenant | `tenant_id` + index on every tenant-owned table in DATABASE.md when `multi_tenant: true` |

**Normalization / denormalization policy (Alfred writes in CONSTRAINTS or DATABASE.md):**

```markdown
## Data design policy
- Default: normalized OLTP (entities + FKs) — not academic 3NF labels; avoid duplicate facts without reason
- Optimize in order: indexes → query shape (no N+1) → cache/read path → denormalize with ADR
- Denormalize only when: access pattern + NFR/capacity justify it; document in ## Denormalization register
- Analytics/reporting read models: separate tables or materialized views — never silent OLTP denorm
```

**Decision tree (Alfred applies at architecture + CR/migration intake):**

| Signal | Schema shape |
|--------|----------------|
| CRUD, modest scale | Normalized entities + FK indexes |
| List/filter hot path | Composite index on (filter, sort) — stay normalized |
| Feed / infinite scroll | Cursor pagination + composite index; denorm only if load test fails |
| Dashboard aggregates | Materialized view / summary table + ADR |
| Fan-out / >20 msg/s sustained | Async write path — not sync INSERT per recipient |
| CR touching schema | Update DATABASE.md + PRD/OpenAPI **before** migration file |

Gatekeeper blocks `cave_inspection: pass` on FAIL items from `validateDatabaseDocQuality` (standard/enterprise). Lite: CONCERNS if data sections thin, not FAIL if merged into ARCHITECTURE.

Set `architecture.database_doc: true` when PASS.

---

## 9. Database migration safety (sub-step 3 — before applying)

**When:** Any sub-step 3 that includes a new migration file.

Alfred reviews the migration diff before running it against any non-empty database:

| Dangerous pattern | Risk | Required action |
|---|---|---|
| `ALTER TABLE ADD COLUMN ... NOT NULL` without `DEFAULT` | Locks table on existing rows | Add `DEFAULT` or use two-step migration |
| `DROP COLUMN` | Irreversible data loss | Confirm with Bruce; add to `tech_debt[]` if deferred |
| `DROP TABLE` | Irreversible | Hard block — require explicit Bruce `proceed anyway` |
| `RENAME COLUMN` | Breaks existing queries/code | Verify all callers updated in same PR |
| Removing unique index | Silent data integrity loss | Flag to Bruce before applying |
| Backfill of existing rows in migration | Can time out on large tables | Flag for staged approach |
| `RENAME TABLE` | Breaks ORM mappings and queries | Verify all callers + DATABASE.md updated in same PR |
| New list filter/sort column | Sequential scan on large tables | Add index in same migration; update DATABASE.md index table |
| Denormalized column added | Sync drift risk | Require ADR + row in DATABASE.md denormalization register |

**Fox action:** Alfred states the migration summary in one line. If any dangerous pattern found: stop, describe the risk, propose the safe alternative. Do not run migration until Bruce confirms.

Set `features[FN].migration_added: true` when sub-step 3 adds a migration file. Set `features[FN].migration_reviewed: true` in yaml after safe review. Fox `--development-gate` **FAIL** when `migration_added` without `migration_reviewed`, or when dangerous patterns remain without `migration_risk_accepted: true`.

---

## 9.1. Query review gate (sub-step 3 — after backend implementation)

**When:** Sub-step 3 complete AND project has a database.

Alfred reviews FN hot-path queries before marking `backend: true`:

| Check | Action |
|-------|--------|
| N+1 pattern | Flag — use join/batch/dataloader |
| `SELECT *` on list endpoints | Flag — project columns |
| Missing `LIMIT` / pagination wrapper | FAIL — ARCHITECTURE pagination strategy |
| Filter column without index | FAIL — add migration + DATABASE.md row |
| Multi-tenant entity without `tenant_id` filter | FAIL — SECURITY.md RLS rule |
| Unbounded join depth (>3 tables on hot path) | CONCERNS — justify or denorm with ADR |

**Optional evidence:** when dev DB available, run `EXPLAIN` on one hot query; log summary in receipt (not required for PASS).

Set `features[FN].query_review: true` in yaml when checks pass or Bruce acknowledges CONCERNS. Fox `--development-gate` **FAIL** when `backend: true`, project has a database, and `query_review` is unset — or when heuristics find SELECT *, missing tenant filter, or unbounded findMany.

---

## 9.2. Data decision ADR triggers (architecture + CR)

Write `gothamFiles/docs/adr/ADR-NNN-*.md` when any of:

- Denormalizing columns or dropping FK for performance
- Materialized view, summary table, or event-sourced read model
- Schema-per-tenant or DB-per-tenant isolation
- Partitioning / sharding
- Expand-contract migration spanning multiple releases

ADR must state: decision, access pattern, consistency/sync strategy, rollback.

---

## 10. OpenAPI breaking change detection (sub-step 1 — when file already exists)

**When:** `gothamFiles/openapi/fN.yaml` already exists (feature was demo_approved in a prior milestone) AND sub-step 1 is re-run for a change.

Before overwriting, Alfred diffs the existing file against the proposed change and flags:

| Breaking change | Example | Action |
|---|---|---|
| Removed endpoint | `DELETE /users/{id}` removed | Hard block — require `BREAKING_CHANGE` acknowledgment |
| Removed required field | `email` removed from request body | Hard block |
| Changed field type | `id: integer` → `id: string` | Hard block |
| Changed status code | `200` → `201` on success | WARN — may break clients |
| Renamed path | `/users` → `/accounts` | Hard block |
| Added required field (request) | New required `role` field | WARN — existing callers break |

**Alfred action on any hard block:**

```
Master Bruce, this change to fN.yaml breaks the existing contract approved in [milestone].

Breaking: [what changed]
Impact: [who breaks — frontend, third-party consumers]

Options:
1. Version the API: add /v2/ prefix, keep /v1/ unchanged
2. Make the field optional (non-breaking)
3. Proceed with breaking change — add migration note to CHANGELOG

Which shall we do?
```

Set `features[FN].openapi_breaking_change: true` in yaml + CHANGELOG entry when proceeding.

---

## 11. i18n implementation gate (when NFR.md i18n = Y)

**When:** `project.i18n: true` in `project-status.yml`.

### Architecture phase additions

Alfred adds to `ARCHITECTURE.md → Frontend`:

```markdown
## i18n
- Library: [i18next / vue-i18n / react-intl / Django i18n / native]
- Locale routing: [path prefix /en/ | query ?lang= | subdomain | accept-header]
- Translation file structure: `public/locales/{lang}/{namespace}.json`
- RTL support: [Y/N — if Y: `dir` attribute on <html>, RTL-safe CSS required]
- Default locale: [en]
- Fallback locale: [en]
- Pluralization: [library handles | custom rules for {lang}]
- Date/number format: [Intl.DateTimeFormat / dayjs-locale / none]
```

### Sub-step 4 (frontend) enforcement

Beyond "no hardcoded strings", Alfred checks:

| Rule | Detail |
|---|---|
| All user-visible strings use i18n function | `t('key')` / `_()` / `gettext()` — zero hardcoded text |
| Translation keys follow namespace convention | `common.save`, `auth.login.title` |
| RTL layout safe | No `margin-left` / `padding-left` fixed — use `margin-inline-start` |
| Pluralization rules implemented | `t('item', { count: n })` not `n === 1 ? 'item' : 'items'` |
| Date/number formatting localized | `Intl.DateTimeFormat(locale)` not `new Date().toLocaleDateString()` |
| Dynamic content (API strings) has fallback | Untranslated API text shown in default locale, not broken |

### Sub-step 4.5 review addition

```
i18n (when project.i18n: true)
- [ ] Zero hardcoded user-visible strings — all through i18n function
- [ ] RTL layout uses logical CSS properties (inline-start/end)
- [ ] Plural forms handled via library, not ternary
- [ ] Date/number formatting uses locale-aware API
```

---

## 12. Third-party API resilience (sub-step 3 — when feature calls external services)

**When:** PRD or architecture mentions an external API call (payment gateway, email provider, maps, AI API, OAuth provider, etc.).

Alfred enforces these patterns in the backend implementation:

| Pattern | Rule | Minimum implementation |
|---|---|---|
| **Timeout** | Every external call must have an explicit timeout | `fetch(url, { signal: AbortSignal.timeout(5000) })` or equivalent |
| **Retry with backoff** | Transient failures (429, 502, 503, 504) must retry | Max 3 retries, exponential backoff: 1s → 2s → 4s |
| **Error boundary** | External failure must not crash the feature | `try/catch` around call; error logged + user-friendly message returned |
| **Fallback** | If external call fails: graceful degradation | Return cached result / disabled feature / empty state — not 500 |
| **Timeout logging** | Slow calls (>threshold from OBSERVABILITY.md) must log WARN | `duration_ms`, service name, endpoint |
| **Secret safety** | API keys in env vars only — never in source | Listed in `ARCHITECTURE.md → Environment variables` |

Alfred flags in sub-step 4.5 review:
```
EXTERNAL API
- [ ] All external calls have explicit timeout
- [ ] Transient errors (429/5xx) have retry with backoff
- [ ] External failure returns graceful response (not unhandled exception)
- [ ] API keys from env vars only — not hardcoded
- [ ] Slow call threshold logged as WARN per OBSERVABILITY.md
```

Alfred does **not** require a circuit breaker library by default — that's complexity for high-scale only. Flag as a `tech_debt[]` suggestion if the external service is business-critical.

---

## 13. GDPR / compliance data retention gate (oracle track — architecture phase)

**When:** `project.track: oracle` AND NFR.md lists GDPR, HIPAA, or similar data regulation.

Alfred must add a `## Data retention` section to `SECURITY.md` before cave inspection passes:

```markdown
## Data retention
| Data type | Retention period | Deletion mechanism | Legal basis |
|---|---|---|---|
| User account data | Until account deleted + 30 days | Soft-delete → hard-delete job | Legitimate interest |
| Audit logs | 90 days | Scheduled purge | Legal obligation |
| PII in emails/logs | 0 days (never persisted) | Scrubbed at ingest | Data minimisation |
```

**Gatekeeper blocks cave PASS** when `track: oracle` **or** NFR signals PII/GDPR/HIPAA/SOC2, and `SECURITY.md` has no `## Data retention` section (Fox `validateSecurityDocQuality`).

**Alfred also checks at sub-step 3 (backend):**
- Every table containing PII has a `deleted_at` column or equivalent soft-delete
- No PII written to application logs (re-check even if NFR.md says N — Alfred scans log statements for email/name/phone patterns)
- If a scheduled deletion job is required: stub is written and added to `ARCHITECTURE.md → Background jobs`

---

## 14. Competitor-hardening gates (Fox scripts — workflow unchanged)

### 14.1 CONSTITUTION.md (kickoff)

**When:** Kickoff debrief on greenfield gotham/oracle.

**File:** `gothamFiles/docs/CONSTITUTION.md` (≤30 lines) — template `templates/CONSTITUTION.md.stub`

Cave inspection: **CONCERNS** if missing (not FAIL — retrofit-safe).

### 14.2 FN.execution.md (sub-step 0)

**File:** `gothamFiles/docs/features/FN-[name].execution.md` beside PRD.

LEAN preflight prefers execution packet over full PRD. Gate: **CONCERNS** if `design: true` but file missing.

### 14.3 Requirements clarity (sub-step 0)

Set `features[FN].requirements_clarity: pass` after 5-bullet reflect-back.

Gate **CONCERNS** if `openapi` starting without `pass`.

### 14.4 Analyze (after sub-step 2, before sub-step 3)

`node scripts/alfred-fox.mjs --analyze --feature FN`

Output: `gothamFiles/.gate/FN-analyze.json`

### 14.4a Development gate (after sub-step 3, before `backend: true` or demo)

`node scripts/alfred-fox.mjs --development-gate --feature FN`

Checks: TDD red-green evidence when `superpowers_strict`; `migration_reviewed` when `migration_added`; `query_review` when database project; dangerous migration patterns; external API timeout/resilience when PRD mentions third-party services.

Output: `gothamFiles/.gate/FN-development.json` — also runs inside `--converge` and yaml sync when `backend: true`.

### 14.5 Converge (after sub-step 4.5, before demo)

`node scripts/alfred-fox.mjs --converge --feature FN`

Runs requirements + design-gate + OpenAPI route checks. Output: `gothamFiles/.gate/FN-converge.json` — blocks demo when `converge_required = true` (default) and FAIL.

### 14.6 Requirements (sub-step 1 — before OpenAPI merge)

`node scripts/alfred-fox.mjs --requirements --feature FN`

Checks: AC ids (`1.` or `AC-1`), `FN.execution.md` present, requirements_clarity pass, AC ↔ OpenAPI `x-ac-ids` **or** TRACEABILITY row (explicit only — keyword heuristic removed).

Output: `gothamFiles/.gate/FN-requirements.json`

### 14.7 Design gate (before demo — UI projects: web-app, mobile, desktop)

`node scripts/alfred-fox.mjs --design-gate --feature FN`

**Demo evidence by platform:**
- **web-app:** `rendered_quality_required` (default ON) — `FN-rendered-quality.json` from E2E/a11y/visual tooling. Stub adapter source is rejected.
- **mobile / desktop:** `ui_demo_evidence_required` (default ON) — `gothamFiles/.gate/demo-FN/smoke-checklist.json` with `platform: mobile|desktop` + screenshots

Checks: `DESIGN.md` (References, Platform & surface, Foundation, Layout, Anti-slop, Quality, Pre-flight; § Motion when depth subtle/expressive), critique + audit stamps, slop scan (web Tailwind + RN StyleSheet/NativeWind), optional `motion` critique dimension.

After Alfred runs `/impeccable audit <target>`:

`node scripts/alfred-fox.mjs --impeccable-audit --feature FN --verdict PASS --summary "a11y/responsive pass"`

After Alfred runs `/impeccable critique <target>`:

`node scripts/alfred-fox.mjs --design-critique --feature FN --verdict PASS --summary "squint pass"`

Opt out of Impeccable audit stamp only: `gothamFiles/.alfred/custom.toml` → `impeccable_required = false`.

### 14.8 Security heuristics (`--verify`)

Fox scans source for secret patterns; checks `.env.example`. Runs with sub-step 3/4 verify.

### 14.9 Superpowers strict (default on for gotham/oracle)

`superpowers_strict = true` (stub default) loads TDD + verification-before-completion on feature sub-steps 2–4.5 when the **Cursor Superpowers plugin** is installed (Fox resolves absolute `SKILL.md` paths into preflight). Fox blocks backend sub-step 3 without **proven** red-green evidence:

```bash
# After red phase fails and green phase passes (Fox rejects bare --tdd):
node scripts/alfred-fox.mjs --verify-evidence --feature F2 --claim tests --exit 0 \
  --summary "red fail then green pass" --source script --tdd \
  --tdd-red-exit 1 --tdd-green-exit 0
```

Turn off only for bat-signal/nano speed runs, or when Superpowers plugin is unavailable (`superpowers_strict = false` in `alfred.toml`).

### 14.10 FAIL layer triage (BMAD Quick Dev)

On gate FAIL / STUCK / block, Fox sets `failure_layer`:

| Layer | Meaning | Alfred does |
|-------|---------|-------------|
| `intent` | Wrong brief / open questions / demo rejected as wrong product | Clarify or intent-debt `--reconcile` — no code |
| `spec` | PRD / OpenAPI / AC / architecture drift | Fix specs first |
| `code` | Implementation / tests / lint | Patch code |

Receipt must include `Layer: intent|spec|code`.


---

## 15. SAST gate (sub-step 3 and 4 verify — mandatory when tool available)

**When:** (`web` or `api` in `delivery_surfaces`, or type `web-app` / `api`) AND a SAST tool is resolvable in the repo or globally.

**Tool priority (Fox auto-detects — Alfred never asks Bruce):**
1. Semgrep (`semgrep --config=auto src/` or `semgrep --config p/owasp-top-ten`) — preferred; free tier covers most stacks
2. CodeQL GitHub Action — CI-only; Fox checks `.github/workflows/` for existing setup
3. `npm audit --audit-level=moderate` — Node fallback; does dependency CVEs, not code patterns

**Fox runs at `--verify` after sub-steps 3 and 4:**

```bash
# Semgrep (install once globally: pip install semgrep)
semgrep --config=auto --json src/ > gothamFiles/.gate/sast-FN.json

# or npm audit fallback
npm audit --json --audit-level=moderate > gothamFiles/.gate/sast-FN.json
```

| Severity | Verdict |
|----------|---------|
| CRITICAL or HIGH findings | FAIL — block sub-step completion |
| MEDIUM findings | CONCERNS — list to Alfred; Bruce decides |
| LOW | Log to `tech_debt[]`; do not block |
| No tool found | WARN once; log `sast: skipped — no tool` in verify-last.json; do not block |

Set `features[FN].sast_clean: true` in yaml after FAIL findings fixed or no findings.

**Alfred after SAST FAIL:** State the finding and the one-line fix in the receipt. Do not paste the full semgrep report.

---

## 16. Automated accessibility gate (sub-step 4 verify — UI projects)

**When:** UI delivery surface (`web` / `mobile` / `desktop` in `delivery_surfaces`, or type `web-app` / `mobile` / `desktop`) AND `NFR.md WCAG != none` AND sub-step 4 (frontend) is complete.

### web-app / desktop (web shell)

**Tool:** axe-core via Playwright (`@axe-core/playwright`) or standalone CLI against dev server routes.

```bash
npx axe http://localhost:PORT/[FN-route] --reporter json > gothamFiles/.gate/a11y-FN.json
```

### mobile (React Native / Expo)

**Tool priority:** `@axe-core/react-native` or Maestro accessibility checks on FN screens. Detox + manual VoiceOver/TalkBack spot-check when automated tool unavailable.

| Situation | Verdict |
|-----------|---------|
| axe/RN tool: Critical or Serious | FAIL |
| Tool unavailable, manual checklist in smoke JSON with `a11y_manual: true` | CONCERNS — Bruce acknowledges |
| Dev server / simulator not running | CONCERNS — note in receipt |

### Shared verdict table (all platforms)
|------------|---------|
| Critical or Serious violations | FAIL — block `frontend: true` |
| Moderate violations | CONCERNS — list to Alfred; Bruce decides |
| Minor / best-practice | Log to `tech_debt[]`; do not block |
| Dev server not running | CONCERNS — Alfred notes; continue after manual check |

Set `features[FN].a11y_clean: true` in yaml after violations fixed or acknowledged.

**Alfred receipt after a11y FAIL:** State the failing element and the fix in one line (e.g., `Image [logo] missing alt text — add alt="Wayne Enterprises logo"`). Never paste the full axe report.

**Audit scope:** FN screens only, **plus any earlier screen that imports a component touched in this sub-step.** Before scoping the axe run, Fox checks the diff for changes under shared component paths (from `ARCHITECTURE.md → Frontend` shared/component-library location, e.g. `src/components/shared/`, `src/ui/`). If a shared component changed, Fox greps all prior `FN-*.md` PRDs for that component name in their `screens:` mapping and adds those screens' routes to this run — not a full re-audit of every screen, only the ones proven to import the changed component.

---

## 17. Performance regression gate (F2+ — --converge before demo)

**When:** `gothamFiles/.gate/perf-baseline.json` exists (captured at F1 demo) AND current feature adds backend routes or frontend bundles.

**Surfaces:** This gate measures **web** `dist/` JS/CSS and **api** latency. For `mobile` in `delivery_surfaces`, binary/Metro size and cold start are audited at **production_readiness** (Solstice § Mobile) — not this converge gate. Skip bundle check when no web surface.

**Fox runs as part of `--converge` before demo:**

```bash
# Compare current build vs baseline
# Bundle (web frontend — skip when delivery_surfaces has no web):
du -k dist/*.js dist/*.css 2>/dev/null | awk '{sum+=$1} END {print sum}'

# API latency (health route as proxy — adapt for FN route if different; skip when no api):
for i in {1..10}; do curl -o /dev/null -s -w "%{time_total}\n" http://localhost:PORT/FN-route; done | sort -n | awk 'NR==int(0.95*NR+1){print $1}'
```

**Thresholds (Fox enforces — configurable in `custom.toml → perf_regression_*`):**

| Metric | CONCERNS | FAIL |
|--------|----------|------|
| JS + CSS bundle | >15% growth vs baseline | >40% growth |
| API p95 latency | >25% increase vs baseline | >100% increase |
| Health route error rate | >0% | >1% |

**Output:** append to `gothamFiles/.gate/perf-baseline.json`:
```json
{ "FN": { "bundle_kb": N, "p95_ms": N, "vs_baseline": { "bundle_pct": N, "latency_pct": N }, "verdict": "PASS|CONCERNS|FAIL" } }
```

**Alfred after CONCERNS/FAIL:** State which metric regressed and likely cause (N+1 query, unbounded array, missing index, large dependency). Do not optimise blindly — report and wait for Bruce.

**Skip:** no `web` in `delivery_surfaces` → skip bundle check. No `api` → skip latency check. Skip latency if dev server not running — log `perf_regression: skipped — no server` and CONCERNS. Mobile-only projects skip this gate entirely (Solstice owns mobile ship metrics).

Set `features[FN].perf_regression_ok: true` when PASS or Bruce acknowledges CONCERNS.

**Shared-component blast radius:** same rule as the a11y gate above — if this sub-step's diff touches a shared component, hook, or backend middleware used by an earlier `demo_approved` feature, Fox adds that feature's route(s) to the perf comparison run (not the full app), since a shared change can regress a screen or endpoint this sub-step never directly touched.

---

## 18. RETROFIT dependency audit (intake gate — before first feature_loop)

**When:** `detectMode() === RETROFIT` AND `phases.done.dependency_audit: false`.

**Trigger:** Automatically after RETROFIT STEP 1 (survey) completes — Fox runs `--dependency-audit` before any feature_loop begins.

**Fox runs:**

```bash
# Node projects
npm audit --json --audit-level=moderate > gothamFiles/.gate/dependency-audit-intake.json
# or: yarn audit --json --level moderate

# Python
pip-audit --json > gothamFiles/.gate/dependency-audit-intake.json
# or: safety check --json

# Go
govulncheck ./... > gothamFiles/.gate/dependency-audit-intake.json
```

| Severity | Verdict |
|----------|---------|
| CRITICAL vulnerabilities | FAIL — Alfred stops; presents CVE list; Bruce must acknowledge before feature_loop |
| HIGH vulnerabilities | CONCERNS — Alfred lists CVEs with recommended upgrades; Bruce confirms proceed |
| MODERATE | Log to `tech_debt[]` with `priority: medium`; do not block |
| LOW | Log to `tech_debt[]` with `priority: low` |

**Output:** `gothamFiles/docs/DEPENDENCY_AUDIT.md` — table of `package | current | fixed_version | severity | CVE`.

**Alfred after FAIL:** *"Master Bruce — the dependency audit found [N] critical CVEs before we begin. I recommend upgrading [package] to [version] before feature_loop starts. Shall I apply the safe upgrades now?"*

Set `phases.done.dependency_audit: true` in yaml after audit is acknowledged (not after all CVEs are fixed — acknowledgement is sufficient to unblock).

### 18.1 Dependency license compliance (same trigger as 18)

**When:** Same trigger as the CVE audit above (RETROFIT intake, and any sub-step 3 that adds a new package) — runs alongside `--dependency-audit`, not as a separate ceremony.

**Fox runs:**

```bash
# Node
npx license-checker --production --json > gothamFiles/.gate/license-check.json
# Python
pip-licenses --format=json > gothamFiles/.gate/license-check.json
# Go
go-licenses report ./... > gothamFiles/.gate/license-check.json
```

Compare each dependency's license against `project.license_policy` (default: block `GPL-3.0`, `AGPL-3.0`, `SSPL`; warn on `LGPL`, `MPL-2.0`, `CDDL`; allow permissive `MIT`/`Apache-2.0`/`BSD`/`ISC`).

| Verdict | Condition |
|---|---|
| FAIL | New dependency (this sub-step) carries a blocked license — copyleft contamination risk for a closed/commercial codebase |
| CONCERNS | Existing dependency (already in the tree) carries a blocked or warn-tier license — flag, don't retroactively block the build |
| PASS | All licenses in the allow tier |

**Alfred after FAIL:** *"Master Bruce — `[package]` is `[license]`, which conflicts with [closed-source / commercial] distribution. Alternatives: `[alt-package-1]` (MIT), `[alt-package-2]` (Apache-2.0). Shall I swap it?"*

Set `features[FN].license_clean: true` (per-feature, new deps only) and `phases.done.license_audit: true` (repo-wide, RETROFIT/milestone) after PASS or Bruce acknowledges CONCERNS. Override policy: `gothamFiles/.alfred/custom.toml → license_policy = { block = [...], warn = [...] }`.

---

## 19. Solstice production-readiness gate (done phase — mandatory CONCERNS)

**When:** `current_phase: done` OR all features `demo_approved: true` AND `production_readiness.solstice_report: false`.

**Gatekeeper verdict:** **CONCERNS** (not FAIL — Bruce may ship with known gaps, but he must see the report first).

**Alfred says (once, clearly):**
> *"Master Bruce — all features are approved. Before Gotham relies on this code, I should like to run a production readiness audit. Shall I ask Solstice?"*

**If Bruce declines:**
- Set `production_readiness.risk_accepted: true` and log in `notes[]`: *"Production readiness audit declined by Bruce on [date]."*
- Gatekeeper clears the CONCERNS once `risk_accepted: true`
- Alfred does not nag further this session

**If Bruce agrees:**
- Read `~/.cursor/skills/production-readiness/SKILL.md` (Solstice)
- Solstice produces `gothamFiles/docs/PRODUCTION-READINESS.md`
- Set `production_readiness.solstice_report: true`, `overall_score: N/10`
- If Solstice flags critical gaps: Gatekeeper CONCERNS until `risk_accepted: true` or gaps resolved

**Gate enforces:** Gatekeeper blocks `current_phase: post_ship` (or any deploy action) until either `solstice_report: true` OR `risk_accepted: true`. Silent proceed (neither flag set) is FAIL.

---

## 20. Legal / procurement review gate (enterprise / oracle — optional elsewhere)

**When:** `project.ceremony_tier: enterprise` OR `project.track: oracle` OR Bruce explicitly asks.

**Skip when:** `project.type: cli / library / internal-web` with no external users or commercial distribution.

Alfred must confirm the following are documented before `post_ship`:

```markdown
## Legal / procurement checklist
- [ ] Terms of Service: [none / drafted / reviewed by counsel]
- [ ] Privacy Policy: [none / drafted / reviewed by counsel] — required if PII collected
- [ ] Cookie / consent policy: [none / required for GDPR/CCPA tracking]
- [ ] Vendor contracts reviewed: [payment processor, email provider, hosting — list]
- [ ] Export / sanctions compliance: [skip if not applicable]
- [ ] Open-source license review: see dependency license compliance (§18.1)
```

**Verdict:**
- **FAIL** if PII is collected and no privacy policy status is recorded — do not ship until Bruce acknowledges.
- **CONCERNS** if any commercial vendor contract is missing or legal review is pending.
- **PASS** if all items checked or explicitly deferred with Bruce acknowledgement.

Set `phases.post_ship.legal_review: pass | concerns | fail` in yaml. Alfred does not draft legal documents; he records whether Bruce has handled them.

---

## 21. Cost impact review (when `devops_required: true`)

**When:** Any architecture change, CR, load-test FAIL, or platform ops step that changes compute/DB/cache tier or adds billable resources.

**Skip when:** `project.devops_required: false` (game-native, cli, library without deploy).

| Check | Rule |
|-------|------|
| `COST-MODEL.md` exists | Component table + baseline/spike totals |
| Budget posture | Matches `NFR.md` § Budget & cost posture |
| Three-number brief | Alfred states current $/mo, projected $/mo, delta before change |
| Ceiling | Delta above `NFR` ceiling → ADR + Bruce *proceed anyway* |
| Approval threshold | Default `project.cost_approval_threshold_usd: 25` — changes above need Bruce confirm |
| Client line | *"Client should afford $X–$Y/mo"* documented when `project.client_facing: true` |

**Fox action:** CONCERNS if cost model missing when `devops_required`; FAIL if Alfred claims infra change without updating `COST-MODEL.md`.

Set `project.platform_ops.cost_reviewed: true` after review.

---

## 21b. Scaling forecast (when `devops_required: true`)

**When:** Architecture phase (after `INFRA-MANIFEST.yml`) and refresh on NFR scale/budget change or Bruce asks *scaling forecast* / *when Kafka* / *future infra*.

**Skip when:** `project.devops_required: false`.

| Check | Rule |
|-------|------|
| `SCALING-FORECAST.md` exists | When NFR scale or capacity profile captured |
| Phase roadmap | Phase 0 starts small (monolith, no bus) |
| Threshold matrix | Metric → action → **Δ $/mo** → ceiling check |
| Architecture evolution | Monolith → modular monolith → selective microservices; messaging ladder |
| Cost trajectory | 12 mo baseline + spike band |
| Bruce calendar | When Alfred should warn before pain |

**Fox action:** CONCERNS if missing or thin when scale inputs complete; not a hard FAIL unless Alfred claims forecast exists and file is absent.

Spec: `gothamFiles/specs/SCALING-FORECAST.md` · Skill: `scaling-forecast.md`

---

## 22. Platform ops gate (when `devops_required: true`)

**When:** `current_phase: platform_ops` OR Bruce requests production setup after Solstice.

**Skip when:** `project.devops_required: false`.

| Check | Rule |
|-------|------|
| `PLATFORM-OPS.md` | Environments, backup/DR, threshold matrix, rollback |
| `COST-MODEL.md` | Linked; totals synced to `INFRA-MANIFEST.yml` |
| `SCALING-FORECAST.md` | Phase roadmap + threshold matrix with Δ $/mo; linked from PLATFORM-OPS |
| Staging evidence | `.gate/PO-staging.json` pass OR Bruce *manual staging confirmed* in yaml |
| Backup drill | `.gate/PO-backup-drill.json` pass before prod cutover |
| MCP tier recorded | `project.platform_ops.mcp_tier: cloudflare \| aws \| manual` |
| Prod cutover | `project.platform_ops.prod_approved: true` only after Bruce *proceed* |

**Lite:** merged § Platform & cost in `ARCHITECTURE.md` — Fox validates combined sections.

**Will not:** Execute prod deploy without gates; require platform ops for game-native/cli/library (no deploy).
