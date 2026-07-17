# Alfred Cookbook

> The complete guide to **Bat-Loop** — what Alfred is, how the Gotham cast works, greenfield and brownfield paths, skills, roles, Bat-computer, Fox, loop engineering, and **every way Bruce invokes Alfred** (grill, stress-test, overnight, Robins, …).
>
> **Audience:** Master Bruce (you) and anyone installing Alfred into a project.
> **Companion guides:** [HOW-TO-USE.md](./HOW-TO-USE.md) (day-to-day), [DAY-1.md](./DAY-1.md) (first hour), [INSTALL.md](./INSTALL.md) (install).
> **Invocation map:** jump to [§18](#18-how-bruce-invokes-alfred-complete-playbook) for grill, Tower, bat-signal, and the full phrase cheat sheet.

---

## Table of contents

1. [What is Alfred?](#1-what-is-alfred)
2. [The Gotham cast (roles)](#2-the-gotham-cast-roles)
3. [How Bruce works](#3-how-bruce-works)
4. [What Alfred includes (features)](#4-what-alfred-includes-features)
5. [Bundled skills](#5-bundled-skills)
6. [Install and bootstrap](#6-install-and-bootstrap)
7. [Greenfield — new project](#7-greenfield--new-project)
8. [Brownfield — existing codebase](#8-brownfield--existing-codebase)
9. [Tracks and workflow profiles](#9-tracks-and-workflow-profiles)
10. [The full pipeline](#10-the-full-pipeline)
11. [Feature loop (build)](#11-feature-loop-build)
12. [Bat-computer, Gatekeeper, Fox](#12-bat-computer-gatekeeper-fox)
13. [Loop engineering (Bat-Loop)](#13-loop-engineering-bat-loop)
14. [Overnight patrol](#14-overnight-patrol)
15. [Team mode](#15-team-mode)
16. [Enforcement tiers](#16-enforcement-tiers)
17. [Where files live](#17-where-files-live)
18. [How Bruce invokes Alfred (complete playbook)](#18-how-bruce-invokes-alfred-complete-playbook)
19. [Recovery and troubleshooting](#19-recovery-and-troubleshooting)
20. [Glossary](#20-glossary)

---

## 1. What is Alfred?

**Alfred** is a Cursor Agent skill that runs a full software engineering process end to end: discovery, requirements, architecture, contract-first APIs, tests-first implementation, review gates, and production readiness.

You talk in **Agent mode** with natural language. Alfred routes phases, captures your decisions, and executes. You do **not** paste playbook files or memorize shortcut commands.

| Piece | Role |
|-------|------|
| **Alfred skill** | Butler that routes phases, writes docs, runs build loops |
| **Bat-Loop** | Loop-engineering mode — Bruce at 3 gates only; Alfred owns everything between |
| **Fox (Lucius Fox)** | Silent technical arm — verify, orient, doctor, smoke, CI |
| **Bat-computer** | `alfred-next.mjs` — next step + files to `@` + `preflight.json` |
| **Gatekeeper** | `alfred-gate.mjs` — yaml must match disk; exit 1 on FAIL |
| **project-status.yml** | Project memory: phase, features, sub-steps, tech debt |
| **gothamFiles/** | Docs, OpenAPI, design, ADRs, approvals, gate state |
| **Ponytail** | Always-on lean-code rule (`.cursor/rules/ponytail.mdc`) |

**Theme:** Wayne Manor. You are **Master Bruce** (product owner + lead). Alfred is the butler. The rest of the cast (Fox, Robins, Barbara, Oracle, Solstice) are roles Alfred loads — you rarely name them.

```
Bruce describes intent
        ↓
Alfred decides track + next step
        ↓
Fox orients / verifies (silent)
        ↓
Alfred executes · Receipt ≤4 lines
        ↓
Bruce: proceed / I approve / wait
```

---

## 2. The Gotham cast (roles)

Alfred is the only character you talk to by default. Others are loaded on demand.

### Core cast

| Character | Who | What they do | Bruce talks to them? |
|-----------|-----|--------------|----------------------|
| **Alfred Pennyworth** | Loop orchestrator | Routes intent, writes docs, runs phases, Receipts | **Yes — always** |
| **Master Bruce** | You | Intent, *proceed*, *I approve*, *wait* | — |
| **Lucius Fox** | Technical arm | Orient, verify evidence, doctor, stuck, clarify, CI | **No** — Alfred delegates |
| **Barbara Gordon** | Tower review | Stress-test idea or architecture before lock | Via Alfred (*stress-test* / *poke holes*) |
| **Oracle** | Compliance | GDPR / HIPAA / SOC2 gap analysis (`track: oracle`) | Via Alfred |
| **Stephanie Brown** | Design prep | Sub-step 0 screen mapping, UX/PRD craft | Via Alfred |
| **Solstice (Kiran Singh)** | Production readiness | Pre-launch audit (security, hosting, SEO, scale) | Via Alfred after *done* |

### Robins (parallel implementers)

Alfred dispatches Task subagents (default: auto via `robins-auto.md`). Manual briefings only if you say *"brief Robins manually"*.

| Robin | Specialty |
|-------|-----------|
| **Dick Grayson** (Nightwing) | Full-stack backend, OpenAPI, DB schema |
| **Jason Todd** (Red Hood) | Security, CI/CD, DevOps, infra, runbooks |
| **Tim Drake** (Red Robin) | Analysis, spikes, ADRs, test strategy, performance |
| **Damian Wayne** | Frontend, design implementation, UI precision |
| **Stephanie Brown** (Batgirl) | Design, wireframes, UX, PRD writing |

### Superheroes (beyond Robin scale)

Solstice is primary for production readiness. Other Justice League names exist for oversized tasks Alfred may reference — still routed through Alfred.

### Team developers (human)

When `project.team.mode: team`, Fox registers humans from `git log` / `git config`. See [Team mode](#15-team-mode).

---

## 3. How Bruce works

### The only three things you must say

| You say | When | Effect |
|---------|------|--------|
| **proceed** / **go** / **yes** | Kickoff debrief · intent lock (sub-step 0) | Alfred writes artifacts / continues |
| **I approve** | Demo per feature | Writes `gothamFiles/.approvals/FN.demo` + `demo_approved: true` |
| **wait** | Anytime | Pause the loop |

Everything else Alfred runs. Receipt ≤4 lines. No *Shall I proceed?* between obvious steps when Bat-Loop `auto_proceed` is on.

### What Bruce owns vs Alfred

| Bruce | Alfred |
|-------|--------|
| Describes what he wants | Infers track (explore / bat-signal / gotham-lite / gotham / oracle) |
| Approves demos and kickoff | Executes every sub-step |
| *Wait* / *why* / *go deeper* | Pause / explain / upgrade depth |
| *Stress-test this* | Offers Barbara Tower review |
| Overrides in plain English | Never asks Bruce to run scripts or pick menus |

### Risk autonomy (standing order only)

Default: **you** approve every demo.

If you explicitly set a risk-autonomy standing order (`approval_policy = "risk"` + `machine_approval = true`), Alfred may machine-approve **low-risk** features only after every hard gate passes. Auth, billing, PII, migrations, destructive work, medium/high risk, missing evidence, and CONCERNS still stop for you.

### Kickoff debrief (greenfield)

When you describe a project, Alfred delivers:

1. What he understood  
2. Honest opinion (scope, risks, architecture)  
3. Workflow he will follow  
4. Enforcement tier  
5. *Shall I proceed?* — **waits** before writing `FEATURE_LIST.md`

No discovery artifacts until you say proceed.

### How Alfred listens (every message)

1. **Natural language routing** (`intents.md`) — *What's next?*, *Fix the login bug*, *Production readiness check*
2. **Concerns capture** (`concerns-capture.md`) — stack/structure declarations recorded same turn
3. **Gap-driven interview** (`adaptive-interview.md`) — infer first; ask only UNKNOWN gaps; `question_count` may be **0**

**Bad:** You said *10 users, cost effective* → Alfred asks *"How many users?"*  
**Good:** Alfred infers monolith + small scale, then asks at most one remaining gap — or drafts docs.

---

## 4. What Alfred includes (features)

### Discovery and planning

- Gap-driven interview (0–10 questions **only for unknowns**)
- Feature list with F-ids, milestones, risk levels
- Platform baseline pass (auth/RBAC proposed from workflow profile)
- Constraints, NFR, out-of-scope, open questions
- Optional domain grill (`grill-with-docs`)
- Kickoff research lanes (stack / product / architecture / pitfalls)

### Requirements and design

- PRD per feature: user stories, binary ACs, security checklist
- Architecture docs: `ARCHITECTURE.md`, `DATABASE.md`, `CICD.md`, `OBSERVABILITY.md`, `DX_SETUP.md`, `SECURITY.md`, `TEST_STRATEGY.md`
- ADRs for significant decisions
- Design system + tokens (when profile requires UI)
- Skill procurement → `SKILL-MANIFEST.yml`
- Environment procurement → MCP/plugins/rules checklist → `ENVIRONMENT-MANIFEST.yml`

### Build loops (per feature)

- OpenAPI **before** implementation
- Tests that **fail first** → backend → observability → frontend
- Plan-check (every PRD AC mapped to a task before backend)
- Flaky-test guard — a fail-then-pass result gets a 3rd confirming run before PASS
- Code review gate; human demo approval
- Design-gate spot-verify — Fox re-checks Impeccable's self-reported audit/critique findings, not just the stamp
- Shared-component blast radius — a11y and perf regression checks widen to earlier screens/routes that import a component touched this sub-step
- Tech debt logging
- Impeccable shape/audit/critique for UI (when required)

### Ship and operate

- ROADMAP, README, CHANGELOG, runbook, dependency audit
- Dependency license compliance (block/warn tiers alongside the CVE audit)
- Repo-wide secret scan at cave inspection and pre-commit
- Production readiness audit (Solstice) — proactive after **done**
- Post-ship planning

### Parallelism and autonomy

- **Robins** — Task subagent dispatch with file ownership DAG
- **Wave** — ordered parallel task waves
- **Patrol** — overnight / headless process loop with budgets and circuit breakers
- **Team mode** — multi-developer lanes from git identity, plus file reservation before a sub-step starts (not just conflict detection after)

### Enforcement

- Cursor hooks (session context + planning lock)
- Gatekeeper (yaml ↔ disk, sub-step order, cave, demo files)
- Ceremony tiers (`lite` / `standard` / `enterprise`) scale how much documentation ceremony a project's size actually needs
- Optional git pre-commit / CI `--strict`

---

## 5. Bundled skills

Deploy copies these into the target project:

| Path | Skill | Purpose |
|------|-------|---------|
| `.cursor/skills/alfred/` | **Alfred** | Main loop butler + Bat-computer scripts (vendored) |
| `.cursor/skills/impeccable/` | **Impeccable** | Design craft, anti-slop, shape/audit/critique |
| `.cursor/skills/production-readiness/` | **Solstice** | Production readiness audit |
| `.agents/skills/caveman/` | **Caveman** | Ultra-compressed chat when you ask for token efficiency |

### Skills Alfred procures later

During architecture, Alfred runs skill procurement (`skill-procurement.md`):

- Searches for stack-specific Agent skills (React, backend, ORM, UI, WCAG, …)
- Resolves conflicts; presents `SKILL-MANIFEST.yml`
- You approve the manifest once
- Feature-loop sub-steps load only the skills listed for that sub-step (LEAN)

### Always-on rules (not skills)

| Rule | Path |
|------|------|
| Ponytail (lazy senior / minimal diff) | `.cursor/rules/ponytail.mdc` |
| Tailwind v4 token discipline | `.cursor/rules/` (deployed stub) |

---

## 6. Install and bootstrap

### Portable bundle (recommended)

1. Copy the `alfred/` folder to the project root  
2. From inside `alfred/`:

```bash
node deploy.mjs
```

3. Reload Cursor once  
4. In Agent: **`Alfred ready`**

Deploy copies skills, runs install (rules, hooks, scripts, `gothamFiles/`), then **removes** the `alfred/` folder in consumer projects (kept in the Alfred maker repo).

| Flag | Effect |
|------|--------|
| `--target <path>` | Install into another project |
| `--copy-only` | Skills only; keep bundle |
| `--keep-bundle` | Install but leave `alfred/` |
| `--check` | Dry run |

### Manual install

```bash
node .cursor/skills/alfred/install.mjs --install
```

Or say **Alfred ready** — Alfred runs install for you.

### Verify

```bash
node .cursor/skills/alfred/install.mjs --check
```

### What persists after install

| Location | Purpose |
|----------|---------|
| `.cursor/skills/*` | Bundled Cursor skills |
| `.agents/skills/*` | Bundled agent skills |
| `.cursor/rules/` | Ponytail + Tailwind |
| `.cursor/hooks/` | Session + yaml + pre-source hooks |
| `scripts/alfred-*.mjs` | Bat-computer, Fox, Gatekeeper, patrol |
| `gothamFiles/` | Docs, gates, approvals |
| `project-status.yml` | Loop state |

---

## 7. Greenfield — new project

**Mode:** NEW / gotham (or gotham-lite when brief qualifies).

### Mental model

```
Brief → kickoff debrief → proceed
  → discovery (FEATURE_LIST + baseline + open questions)
  → PRDs (one per F-id)
  → architecture + skill/environment manifests
  → cave PASS
  → design_system (if profile requires UI)
  → feature_loop: F1 foundation scaffold → F2…Fn product features
  → done → production_readiness → post_ship
```

**Hard rule:** Never scaffold or write product code before FEATURE_LIST → PRDs → architecture → cave PASS.

### Step-by-step recipe

**1. Install Alfred** (section 6).

**2. Open Agent with a rich brief:**

```
Alfred, I need a cost-effective task tracker for about 10 users on our team.
We're using React, Node, Express, Tailwind in a monorepo — feature-sliced frontend,
modular monolith backend, Zustand for state.

This is my project — what's your opinion, and how are we going to do it?
```

Alfred captures declarations, gap-scans, detects planning lock, delivers kickoff debrief.

**3. Say proceed** when the plan looks right.

**4. Answer only residual gaps** (one question per turn, or zero).

**5. Phases in order**

| Phase | You do | Alfred produces |
|-------|--------|-----------------|
| **discovery** | Review / fill gaps | `FEATURE_LIST`, `NFR`, `CONSTRAINTS`, `OUT_OF_SCOPE` |
| **prd** | Review PRDs | `gothamFiles/docs/features/F*.md` |
| **architecture** | Approve skill + environment manifests | Arch docs, ADRs, manifests |
| **cave inspection** | Fix FAIL items | Gatekeeper PASS |
| **design_system** | Design interview; fix WCAG flags | Tokens, DESIGN_SYSTEM, PRODUCT.md |
| **feature_loop** | Demo each feature | Code + tests per F-id |
| **done** | Review ship checklist | README, CHANGELOG, RUNBOOK |
| **production_readiness** | Review audit | `PRODUCTION-READINESS.md` |

**6. Approve demos** — test against ACs → **"I approve"**.

**7. Production readiness** — Alfred asks after done; say yes anytime.

### F1 — foundation first

F1 is **scaffold only** (monorepo shells, health endpoint, lint/CI stubs, design-system shell). Auth is never folded into F1 — it is a separate feature when the profile requires it.

### Target human turns (Bat-Loop)

Kickoff (1) + demo per feature (N) + production readiness (1) ≈ **N+2**, not dozens of *Shall I proceed?* prompts.

---

## 8. Brownfield — existing codebase

**Mode:** RETROFIT. Playbook: `playbook-retrofit.md`.

### When

Code already exists; Alfred docs / `project-status.yml` do not — or are incomplete.

### How it works

1. Say **Alfred** (or describe the retrofit goal).  
2. Bat-computer / Fox detects **RETROFIT**.  
3. First session: Fox `--context` → `PROJECT-CONTEXT.md`.  
4. Alfred surveys the estate (stack, routes, screens, schema, tests, observability, debt).  
5. Large repos: Fox domain-chunks or `--map` → `MAP-REPORT.md`.  
6. Automatic dependency audit before extending the estate (CRITICAL CVEs block until you proceed).  
7. Backfill docs from **reality**, not aspiration.  
8. Gap-scan for planned-but-unbuilt work.  
9. Write `project-status.yml` reflecting what is actually done.  
10. Enter normal phases for remaining work (often PRD/arch for new features, or bat-signal for bugs).

### Survey prompt (Alfred may run)

Alfred surveys: stack, routes, screens, DB, tests, observability, DX tooling, gaps, tech debt — **report only, no changes** until you agree to proceed.

### Golden rules for retrofit

- Do not mark features `demo_approved` without real evidence  
- Do not invent ACs for code that does not exist  
- Prefer bat-signal for small fixes; full gotham for net-new product surface  
- Cave inspection still required before large feature_loop work

---

## 9. Tracks and workflow profiles

### Tracks (Alfred infers)

| Track | When | Pipeline |
|-------|------|----------|
| **explore** | Thinking / brainstorm | No yaml writes |
| **bat-signal** | Bug or tiny change (1–3 ACs) | Tests → fix → lint → approve |
| **nano** | ≤1-file edit | Fast path; bypasses some planning lock |
| **gotham-lite** | ≤8 features after planning gates | Slimmer arch; still FEATURE_LIST, PRDs, cave, demos |
| **gotham** | Default new product | Full discovery → ship |
| **oracle** | GDPR / HIPAA / SOC2 in NFR | Gotham + compliance gaps |

### Workflow profiles (Alfred infers)

| Profile | Signals | design_system |
|---------|---------|---------------|
| **saas-web** | SaaS, roles, admin, signup | required |
| **internal-web** | Internal tool | optional |
| **web-app** | Generic web UI | required for public UI |
| **api** | API-only | skip |
| **cli** | CLI | skip |
| **library** | npm package / SDK | skip |
| **mobile** | RN / Flutter / native | required |

Profiles drive **platform baseline features** (e.g. auth + RBAC for saas-web). Alfred proposes missing baselines or parks them in `OPEN_QUESTIONS.md` — never silently omits them.

### Ceremony tier (scale, independent of profile)

Profile picks **what kind** of thing you're building; tier picks **how much ceremony** a project of this size needs — orthogonal to each other. Fox infers tier from FEATURE_LIST size right after the baseline pass, and re-checks it at every milestone.

| Tier | Signal | What shrinks |
|------|--------|--------------|
| **lite** | ≤5 features, solo dev, no `oracle` | Architecture docs merge into one file; no standalone ADRs; cave inspection runs once |
| **standard** | 6–20 features, or team size 2+ | Full phase chain — the default depth |
| **enterprise** | 20+ features, `oracle`, or a large declared engagement | Adds `--planning-brief` offer, blast-radius review every milestone, cross-team conflict zones |

Growing past `lite` mid-build triggers a one-time upgrade offer — Alfred never silently downgrades `standard` back to `lite` on its own.

---

## 10. The full pipeline

```mermaid
flowchart TB
  subgraph plan [Planning]
    D[discovery]
    P[prd]
    A[architecture]
    CI[cave inspection]
    DS[design_system]
  end
  subgraph build [Build per feature]
    FL[feature_loop]
  end
  subgraph ship [Ship]
    DN[done]
    PR[production_readiness]
    PS[post_ship]
  end
  D --> P --> A --> CI --> DS --> FL
  FL --> FL
  FL --> DN --> PR --> PS
```

**Golden rules**

- One feature at a time in `feature_loop` (F2 demo before F3 starts — Fox enforces)
- Prefer LEAN activation in build loops; FULL for discovery/architecture
- Attach only Bat-computer preflight files (max 5)
- Cave inspection before feature code
- Open questions must be empty before PRDs and before feature_loop

---

## 11. Feature loop (build)

### Sub-steps (product features)

| Sub-step | Name | Output |
|----------|------|--------|
| **0** | Design prep | PRD `screens:` mapping (React-first when stack is React; no HTML mockups by default) |
| **0.5** | Spike | Spike doc if `risk: high` |
| **1** | OpenAPI | `gothamFiles/openapi/fN.yaml` |
| **2** | Tests | Failing tests per AC |
| **3** | Backend | Code until tests green |
| **3.5** | Observability | Logs, error capture (may skip on gotham-lite) |
| **4** | Frontend | UI per design + OpenAPI + CONSTRAINTS |
| **4.5** | Code review | Security, contract drift, lint |
| **5** | Demo | You **I approve** → approval file |

### Natural language examples

```
Continue with the auth feature.
Write the API contract for login.
Implement the backend for F2.
Build the UI for the dashboard.
Review F2 before I demo it.
I approve.
```

Alfred resolves the F-id and picks the **lowest incomplete sub-step**.

### Fox phase gates inside the loop

| After | Fox |
|-------|-----|
| Sub-step 1 | `--requirements` |
| Sub-step 2 | `--analyze` |
| Before backend | `--plan-check` (AC → tasks) |
| Sub-steps 3 / 3.5 / 4 / 4.5 | `--verify` + evidence |
| Before demo | `--design-gate` + `--converge` + optional smoke |
| Any FAIL | `--guardrails --append` (Signs) |
| Same FAIL ×3 | `--stuck` → Bruce resolves |

### Verification iron law

```
NO PASS CLAIM WITHOUT FRESH EVIDENCE IN THIS SESSION
```

Alfred/Fox must run the proving command, read exit code/output, record `verify-last.json`, then claim PASS.

**Flaky-test guard:** a fail-then-pass result never counts as PASS on its own — Fox re-runs a third time; 2/2 green confirms and the test is logged to a watchlist, any repeat failure is treated as a real bug, not flakiness. Only a *hard* (repeatable) FAIL advances the STUCK counter.

**Design evidence is in scope too:** Impeccable's `/impeccable audit` and `/impeccable critique` verdicts are self-reported the same way code claims are — `--spot-verify` re-checks the specific findings claimed fixed before demo, not just the stamp.

---

## 12. Bat-computer, Gatekeeper, Fox

### Bat-computer

```bash
node scripts/alfred-next.mjs
```

Shows mode, phase, feature, next sub-step, gate status, and up to 5 files to `@`. Writes `gothamFiles/.gate/preflight.json` for LEAN activation. Shows **BLOCKED** when Gatekeeper FAILs during build phases.

**Bruce never needs to run this** — Alfred runs it. Useful if you want the dashboard yourself.

### Gatekeeper

```bash
node scripts/alfred-gate.mjs
node scripts/alfred-gate.mjs --cave --write-cave
node scripts/alfred-gate.mjs --verify
node scripts/alfred-gate.mjs --verify --strict
```

| Check | Example |
|-------|---------|
| Sub-step order | Cannot set `backend: true` before `openapi` + `tests` |
| Artifact sync | `openapi: true` requires `fN.yaml` on disk |
| Cave | PRDs, NFR, SECURITY, approved manifest before feature_loop |
| Demo | `demo_approved` requires `.approvals/FN.demo` |
| Traceability | PRD ACs in `TRACEABILITY.md` before demo |
| Verify mode | lint / typecheck / test + OpenAPI paths in source |

### Fox (Lucius Fox)

```bash
node scripts/alfred-fox.mjs --orient
```

| Command family | Purpose |
|----------------|---------|
| `--orient` | Every activation — writes `orientation.json`, `STATE.md`, preflight |
| `--verify` / `--verify-evidence` | Proof for PASS claims |
| `--doctor` | Fix yaml/disk drift |
| `--clarify` | ≤5 gaps before PRD |
| `--research` | Kickoff research lanes |
| `--stuck` | Circuit breaker after 3× same FAIL |
| `--context` | Brownfield map → PROJECT-CONTEXT |
| `--who` / `--team-status` | Team mode identity |
| `--reserve` / `--release` | File reservation before sub-step 3/4 in team mode |
| `--secret-scan` | Repo-wide secret scan — cave inspection + pre-commit |
| `--license-check` | Dependency license compliance alongside CVE audit |
| `--headless --once` | One patrol iteration prep |

Bruce hears: *"I've asked Fox to verify the cave"* — not the command names.

### Cursor hooks

| Hook | Effect |
|------|--------|
| `sessionStart` | Injects Alfred context + Bat-computer output |
| `postToolUse` on `project-status.yml` | Reminds next + gate |
| `alfred-pre-source` | **Denies** product/scaffold edits during planning phases |

---

## 13. Loop engineering (Bat-Loop)

Bat-Loop is Alfred’s adoption of loop-engineering primitives (automations, worktrees, skills, MCP, sub-agents, memory, hard stops) mapped onto the Gotham cast.

### Bruce’s 3 gates

| # | Moment | Bruce says |
|---|--------|------------|
| 1 | Intent freeze | *proceed* / *go* (kickoff) |
| 2 | Spec freeze | *proceed* (sub-step 0 reflect-back) |
| 3 | Verification | *I approve* (demo) |

### One loop cycle (one sub-step)

1. Fox `--orient` → read `orientation.json` + `preflight.json`  
2. Alfred acts — playbook shard + max 5 files  
3. Fox verify + phase gates  
4. yaml → `alfred-next` → `alfred-gate` → session-digest  
5. If `auto_proceed` and PASS → next bounded step  
6. Stop at approval · risk · budget · STUCK · POOR · discovery cap  

### Osmani → Gotham map

| Primitive | Gotham |
|-----------|--------|
| Automations | `alfred-patrol.mjs` + Fox orient/gates |
| Worktrees | Robin / feature worktrees |
| Skills | Playbook shards, manifest, design-tone |
| MCP | Context7, GitLab, Figma, browser |
| Sub-agents | Robins, Wave, adversarial review |
| Memory | `project-status.yml`, STATE.md, session-digest |
| Hard stops | iteration · token · cost · executor · no-progress · STUCK · context · risk |

### Hard stops (Fox-enforced)

| Stop | Typical threshold |
|------|-------------------|
| Iteration cap | 5 per impl sub-step |
| Gutter / STUCK | Same FAIL ×3 |
| Patrol max | default 20 |
| Budget | configured tokens / cost |
| Demo | Bruce (or explicit low-risk machine policy) |
| Context ROTATE | ≥80k tokens (bytes÷4) |
| Discovery cap | default 12 turns |
| Intent debt | Demo rejected 2× same F-id → reconcile; **3×** → escalates to Barbara tower-review or a from-scratch PRD rewrite instead of a 4th auto-patch |
| Runtime proof | Auto-required (regardless of config) for payments/booking/concurrent-write features |

### FAIL layer triage

When something fails, Fox sets `failure_layer`:

| Layer | Fix |
|-------|-----|
| `intent` | Clarify brief / open questions — **no code** |
| `spec` | PRD, OpenAPI, AC, architecture |
| `code` | Implementation / tests / lint |

Do not patch code when the layer is intent or spec.

### Anti-patterns (never)

- *Shall I proceed?* when `auto_proceed: true`  
- Mark `demo_approved` without Bruce *I approve* (unless explicit low-risk policy + hard evidence)  
- Retry code when failure layer is intent/spec  
- Claim PASS without fresh Fox verify evidence  

---

## 14. Overnight patrol

Say: *overnight*, *headless*, *finish F3 through sub 4*.

### Preferred runtime

```bash
node scripts/alfred-patrol.mjs --feature F3 --executor "<agent adapter command>"
```

Alfred configures the executor — Bruce does not type it. The process loop:

- Orient → one bounded task → verify → record → decide  
- Crash-safe `--resume`, exclusive lock  
- Stops at demo gate (or low-risk machine approval if standing order set)  
- Stops on budget, STUCK, POOR context, 3× executor fail, 3× no progress  

### Fallback

Fox `--headless --once` prepares one iteration. Cursor `/loop` is optional only when no executor adapter is configured.

### Morning ritual

Open Agent → *Where were we?* → review Receipt / STATE → demo → **I approve**.

---

## 15. Team mode

Activates when team size > 1 or `project.team.mode: team`.

- Fox registers developers from `git log` / `git config` — **no membership questionnaire**  
- Lead owns F1 and shared OpenAPI; assigns features after architecture  
- Each developer’s session filters to their lane (`--who`)  
- Parallel work after F1 `demo_approved` + contract locked  
- Conflict zones: OpenAPI, shared types, schema, ARCHITECTURE  
- File reservation before sub-step 3/4 — Fox blocks starting work on a file another developer already reserved, instead of only detecting the collision after the fact; stale reservations auto-release after 4h  
- Contract amendments go through lead via `OPEN_QUESTIONS.md`  
- *team status* → assignment table  

See `team.md` for full assignment and handoff rules.

---

## 16. Enforcement tiers

| Tier | What | When |
|------|------|------|
| **1 — Planning lock (default)** | Pre-source deny during discovery/PRD/arch; Gatekeeper on yaml | Day one through cave |
| **2 — Build mandatory (default)** | Gatekeeper on every yaml edit in feature_loop; sub-step order | Coding |
| **3 — Strict (optional)** | Git pre-commit `--strict` and/or CI `--verify --strict` | Agent skips gates repeatedly |

```bash
# Tier 3 optional
node scripts/alfred-hooks.mjs install
git config core.hooksPath .githooks
```

Fast paths: `bat-signal` and `nano` bypass source lock for hotfixes and tiny edits.

---

## 17. Where files live

### Skill pack (after deploy)

```
.cursor/skills/alfred/
  COOKBOOK.md           ← this file
  HOW-TO-USE.md
  SKILL.md
  loop-engineering.md
  fox.md
  autonomy.md
  intents.md
  team.md
  playbook-*.md
  templates/
  vendor/scripts/       ← also copied to scripts/ on install
```

### Repo root

```
project-status.yml
scripts/alfred-*.mjs
.cursor/rules/ponytail.mdc
.cursor/hooks.json
```

### Project artifacts

```
gothamFiles/
  .approvals/       ← FN.demo
  .gate/            ← preflight, orientation, STATE, verify-last, guardrails
  .alfred/          ← custom.toml standing orders
  docs/             ← FEATURE_LIST, NFR, ARCHITECTURE, features/, adr/
  openapi/          ← f1.yaml, f2.yaml, …
  design/           ← optional refs
```

---

## 18. How Bruce invokes Alfred (complete playbook)

**Rule:** speak natural English. Never memorize script names. Alfred reads `intents.md` every turn and routes.

Quick index:

| Goal | Jump to |
|------|---------|
| Grill domain + edge cases → FEATURE_LIST | [18.1 Grill](#181-grill-an-idea-grill-with-docs) |
| Kill/keep the product idea fast | [18.2 Stress-test idea](#182-stress-test-the-idea-barbara--tower) |
| Stress-test stack / architecture | [18.3 Stress-test tech](#183-stress-test-the-stack--architecture) |
| Explore without writing docs | [18.4 Explore](#184-explore--compare-options) |
| Full product build | [18.5 Kickoff & greenfield](#185-kickoff--greenfield) |
| Existing repo | [18.6 Brownfield](#186-brownfield--retrofit) |
| Bug / tiny fix | [18.7 Bat-signal & nano](#187-bat-signal--nano) |
| Build a feature | [18.8 Feature loop](#188-feature-loop--build-commands) |
| Parallel work | [18.9 Robins & Wave](#189-robins--wave) |
| Overnight | [18.10 Patrol](#1810-overnight--headless-patrol) |
| Team | [18.11 Team](#1811-team-mode) |
| Scope change | [18.12 Pivot](#1812-scope-change--pivot) |
| Ship / audit | [18.13 Ship](#1813-ship--production-readiness) |
| Design craft | [18.14 Impeccable](#1814-impeccable--design-craft) |
| Tooling / MCP | [18.15 Environment](#1815-environment--skills--mcp) |
| Spec drift | [18.16 Reconcile](#1816-spec-sync--reconcile) |
| Voice / brevity | [18.17 Voice modes](#1817-voice--brevity) |
| Full phrase cheat sheet | [18.18 Cheat sheet](#1818-full-phrase-cheat-sheet) |

---

### 18.1 Grill an idea (`grill-with-docs`)

**What it is:** Deep domain grilling — one question at a time, recommended answers, edge-case harvest. Best path from a vague idea to a sharp FEATURE_LIST.

**Prerequisite:** skill installed (not bundled with Alfred):

```bash
npx skills add -g grill-with-docs
```

**When:** Discovery **sub-step 0** — after kickoff *proceed*, **before** FEATURE_LIST is locked. Also good on brownfield plans.

**How Bruce invokes it (pasteable):**

```
Alfred — I have this idea: [product, users, problem].

Before we lock FEATURE_LIST, grill it with grill-with-docs.
Walk every branch, force edge cases, sharpen domain language,
then draft the best FEATURE_LIST (F1 = foundation), OUT_OF_SCOPE,
and OPEN_QUESTIONS.
```

Shorter forms Alfred also understands:

```
Grill this idea with grill-with-docs before FEATURE_LIST.
Domain grill — harvest edge cases, then write FEATURE_LIST.
Reopen discovery — grill with grill-with-docs and rewrite FEATURE_LIST.
```

**What Alfred does:**

1. Loads `grill-with-docs` SKILL.md  
2. Asks **one question per turn** (with a recommended answer)  
3. Maps terms → `gothamFiles/docs/CONSTRAINTS.md` (not root `CONTEXT.md`)  
4. Hard decisions → `gothamFiles/docs/adr/ADR-….md`  
5. Runs edge harvest → `gothamFiles/docs/EDGE_CASES.md`  
6. Sets `phases.discovery.grill: true` + `edge_cases_harvested: true`  
7. Drafts / rewrites FEATURE_LIST + baseline pass (auth/RBAC if profile needs it)

**Then you say:** *proceed* into PRDs — edge cases become `[edge case]` ACs later.

**Grill vs Tower (don't confuse them):**

| | Grill (`grill-with-docs`) | Tower (Barbara) |
|--|---------------------------|-----------------|
| Depth | Deep, multi-turn interview | Short adversarial block (≤12 lines) |
| Output | EDGE_CASES, CONSTRAINTS, ADRs, FEATURE_LIST | Kill/keep + Alfred updates docs |
| Invoke | *grill … with grill-with-docs* | *stress-test the idea* |
| Best for | Best feature list + edges | Viability / “what kills this?” |

**Recommended combo for a new idea:**

```
1) Kickoff brief → proceed
2) Grill with grill-with-docs → EDGE_CASES + FEATURE_LIST draft
3) Stress-test the idea (Barbara) once → lock FEATURE_LIST
4) Proceed to PRDs
```

---

### 18.2 Stress-test the idea (Barbara / Tower)

**What it is:** Fast adversarial **idea review** — problem fit, who suffers, what kills it. Barbara advises; Alfred updates artifacts.

**How Bruce invokes it:**

```
Stress-test the idea.
Poke holes in my idea.
Is this idea good? Will this solve the real problem?
What kills this product?
Steel-man the idea before we lock FEATURE_LIST.
Tower review on the idea.
```

**When Alfred offers (you don't have to ask):**

At idea lock (kickoff / before FEATURE_LIST), Alfred may say once:

> *Shall I ask Barbara to stress-test the idea before we lock the feature list?*

You reply: **yes** / **skip** / **wait**.

**Config** (`gothamFiles/.alfred/custom.toml` → `stress_review`):

| Value | Behavior |
|-------|----------|
| `on_request` | **Default** — offer once at locks; always available when you ask |
| `idea` | Auto-offer after kickoff debrief and before discovery closes |
| `architecture` | Also auto-offer at stack/ADR lock |

**You never name Barbara.** Say *stress-test* / *poke holes*.

---

### 18.3 Stress-test the stack / architecture

**How Bruce invokes it:**

```
Stress-test the stack.
Stress-test the architecture.
Poke holes in this ADR.
What kills this design?
Shall I ask Barbara for a Tower review?   ← Alfred may offer this; you can also pull it
```

Runs **technical** Tower mode before commit-grade locks (stack, arch pattern, ADR). Same yes/skip/wait gate.

---

### 18.4 Explore / compare options

**No yaml, no FEATURE_LIST** — thinking only.

```
I'm thinking about X vs Y — explore the options.
Not sure if we should build a SaaS or an internal tool — pros and cons.
What if we used Cloudflare Workers instead of a VPS?
Map the codebase / what's in this repo.
```

Alfred uses `playbook-explore.md`. When you pick one option, say *proceed* / *let's build X* to enter discovery. Map → Fox `--map` → `MAP-REPORT.md`.

---

### 18.5 Kickoff & greenfield

```
Alfred, I want to build [idea] for [users]. Stack: […]. Constraints: […].
What's your opinion, and how are we going to do this?
```

Alfred → kickoff debrief → **Proceed, Master Bruce?** → you say **proceed**.

Other planning phrases:

| You say | Alfred does |
|---------|-------------|
| *Let's plan a new app* | Discovery |
| *Write PRDs for all features* | PRD phase |
| *Design the architecture* | Architecture |
| *Are we ready to start coding?* | Cave inspection |
| *Find skills for our stack* | Skill procurement |
| Paste Excel / bullets / feature table | Normalize to FEATURE_LIST only — **no code** |

---

### 18.6 Brownfield / retrofit

```
Alfred — this is an existing codebase. Survey it and set up the loop.
Alfred — retrofit: map reality into project-status and docs.
```

Fox `--context` on first session → `PROJECT-CONTEXT.md`. Large repos get chunked survey / `--map`.

---

### 18.7 Bat-signal & nano

**Bat-signal** (bug / small change):

```
Fix the login redirect — users land on a blank page after OAuth.
There's a regression on checkout total.
Hotfix: session timeout is wrong.
```

Loop: repro → failing test → fix → Fox verify → **I approve**. Max 5 iterations.

**Nano** (≤1 file, ≤2 ACs, no security): Alfred auto-detects; bypasses planning source lock. You usually just describe the one-liner.

---

### 18.8 Feature loop / build commands

| You say | Alfred does |
|---------|-------------|
| *Continue with F2* / *Continue with auth* | Lowest incomplete sub-step |
| *Write the API contract for login* | Sub-step 1 OpenAPI |
| *Write tests first for auth* | Sub-step 2 |
| *Implement the backend* | Sub-step 3 |
| *Build the UI for the dashboard* | Sub-step 4 |
| *Review F2 before I demo it* | Sub-step 4.5 |
| *I approve* | Demo file + `demo_approved` |
| *Wait* | Pause |

Gates you still own: kickoff **proceed**, intent-lock **proceed**, demo **I approve**.

---

### 18.9 Robins & Wave

Alfred often **offers** when parallel work is safe:

> *The Robins are available, Master Bruce. Shall I brief them?*

```
Yes — dispatch the Robins.
Can we parallelize?
Brief Robins manually.          ← fallback: you paste briefs yourself
```

Default path: `robins-auto.md` (Task subagents). Wave (2+ pending tasks) may dispatch without asking when `wave_required: true`.

---

### 18.10 Overnight / headless patrol

```
Overnight — finish F3 through sub 4.
Run overnight on F2.
Headless patrol until demo.
Unattended until backend is green.
```

Alfred sets `headless_patrol`, runs `alfred-patrol.mjs` when an executor is configured. **Stops before demo** — morning: *Where were we?* → **I approve**.

---

### 18.11 Team mode

```
Team status / who owns what?
What's my work? / my tasks
Assign F5 to Alice
Bob is leaving — redistribute his features
Pair Alice and Bob on F4
[name] is lead
```

Fox identifies you from `git config` — no membership questionnaire.

---

### 18.12 Scope change / pivot

```
Drop F3.
Add a billing feature to the list.
Change direction — we need SSO instead of password auth.
Go back to F2 / revive F4 / undo that pivot.
How did we get here? / show pivot history / pivot log
```

Destructive drops need your confirm. Logged in `PIVOT-LOG.md`.

---

### 18.13 Ship / production readiness

```
Wrap up the project.
Production readiness check?
Can you do a production readiness audit?
Yes — run Solstice.                 ← after Alfred suggests at done
```

Alfred may offer Solstice at **done**. You can ask anytime.

**Oracle (compliance):** if NFR has GDPR/HIPAA/SOC2, track becomes `oracle`. Or:

```
Shall I call Oracle? / run a compliance gap analysis
```

---

### 18.14 Impeccable / design craft

Usually automatic on UI projects (`impeccable_required`, default on). You can also pull:

```
Shape the dashboard with Impeccable.
Audit this screen for slop / WCAG.
Critique the settings page before demo.
```

Alfred runs shape (sub-step 0) → audit (before frontend done) → critique (before demo); Fox stamps for design-gate.

---

### 18.15 Environment / skills / MCP

```
Find skills for our stack.
Approve the skill manifest.
Alfred environment / environment setup / what MCP do we need?
What tools are missing?
```

Skill procurement at architecture; environment procurement after manifest → `ENVIRONMENT-MANIFEST.yml`. Bruce installs some MCP/plugins in Cursor Settings; Alfred installs what it owns after *proceed*.

---

### 18.16 Spec sync / reconcile

```
Spec drift / out of sync / reconcile spec
Track this in GitLab / create issues
```

Fox `--reconcile` / `--tasks-export`.

---

### 18.17 Voice / brevity

| You say | Effect |
|---------|--------|
| *Talk less* / *Receipt only* | Alfred stays ≤4 line Receipts |
| *Why?* / *explain* / *go deeper* | `why-mode.md` — fuller explanation |
| *caveman mode* / *talk like caveman* | Caveman skill (token-compressed); *stop caveman* / *normal mode* to exit |
| *Wait* / *hold* / *stop* | Pause loop |

Alfred’s default voice stays butler (Master Bruce) — Caveman is opt-in.

---

### 18.18 Full phrase cheat sheet

| Phrase | Route |
|--------|-------|
| *Alfred ready* | Install / onboard |
| *Alfred* / *hello* / *What's next?* / *Continue* | Orient → next step |
| *Where were we?* / *status?* | Recap |
| *Proceed* / *go* / *yes* | Kickoff / intent lock |
| *I approve* | Demo gate |
| *Wait* | Pause |
| *Why …?* | Why-mode |
| *Grill … grill-with-docs* / *domain grill* | Discovery grill + EDGE_CASES |
| *Stress-test the idea* / *poke holes in my idea* | Tower idea |
| *Stress-test the stack/architecture* | Tower technical |
| *Explore* / *thinking about* / *pros and cons* | Explore (no yaml) |
| *Map the codebase* | Fox map |
| *Fix the bug* / *hotfix* / *regression* | Bat-signal |
| *Continue with F2* / *backend* / *UI* / *tests* | Feature sub-step |
| *Overnight* / *headless* | Patrol |
| *Parallelize* / *dispatch Robins* | Robins |
| *Drop F3* / *pivot* / *revive* | Scope-change |
| *Pivot log* / *how did we get here* | Pivot history |
| *Team status* / *Assign F3 to …* | Team |
| *Production readiness* | Solstice |
| *Environment setup* / *what MCP* | Environment procurement |
| *Spec drift* / *reconcile* | Fox reconcile |
| *Talk less* | Receipt mode |
| *Caveman mode* | Caveman skill |

### Declarations (any phase — captured same turn)

No special command — just state facts:

```
I'm using React, Node, Express, Tailwind in a monorepo.
No mobile in v1. GDPR required.
10 users, cost effective.
Three developers on this project.
```

Alfred writes CONSTRAINTS / NFR / yaml immediately and does not re-ask.

### Session control (the only three you must remember)

| Gate | Say |
|------|-----|
| Intent / kickoff | **proceed** |
| Demo | **I approve** |
| Pause | **wait** |

Everything else is optional pull phrases from this section.

---

## 19. Recovery and troubleshooting

| Problem | Fix |
|---------|-----|
| Lost chat context | *Where were we?* — Fox STATE + yaml survive |
| Alfred re-asks known facts | Remind him; gap scan should skip |
| Gatekeeper FAIL | Fix artifacts or revert dishonest yaml flags |
| STUCK | Resolve cause Fox named; then *proceed* |
| Scope changed | *Drop F3* / *change direction* → pivot log |
| Hooks not firing | Reload Cursor; check `.cursor/hooks.json` |
| Agent skips gates | Run Gatekeeper manually; enable tier 3 |
| Context saturated | Fresh chat — Fox sets `new_chat_required` |
| Wrong intent looping | Intent debt → reconcile before more code |

---

## 20. Glossary

| Term | Meaning |
|------|---------|
| **Alfred** | Loop butler skill + orchestrator |
| **Bruce** | You — intent + approval gates |
| **Fox** | Silent verifier / orient / doctor |
| **Bat-Loop** | Loop engineering with 3 Bruce gates |
| **Bat-computer** | `alfred-next.mjs` + preflight |
| **Gatekeeper** | `alfred-gate.mjs` — yaml ↔ disk |
| **Cave inspection** | Readiness gate before feature_loop |
| **feature_loop** | Per-feature sub-steps 0–5 |
| **demo_approved** | You tested and said *I approve* |
| **LEAN / FULL** | Token-optimal vs full planning activation |
| **preflight.json** | Max 5 `@` files + skills for this turn |
| **Robin** | Parallel Task subagent |
| **Tower review** | Barbara stress-test before lock |
| **Domain grill** | `grill-with-docs` — deep interview + EDGE_CASES before FEATURE_LIST |
| **EDGE_CASES.md** | Harvested edges from grill; feed PRD `[edge case]` ACs |
| **gotham / bat-signal / oracle** | Tracks |
| **RETROFIT** | Brownfield mode |
| **Patrol** | Overnight deterministic loop |
| **Ponytail** | Minimal-diff coding rule |
| **Receipt** | ≤4 line status after Alfred acts |
| **Sign** | Guardrails failure memory entry |
| **Ceremony tier** | `lite` / `standard` / `enterprise` — scales documentation depth by FEATURE_LIST size, independent of workflow profile |
| **File reservation** | Fox reserves a sub-step's declared files before writing, in team mode, to prevent same-file collisions before they happen |
| **Flaky-test guard** | A fail-then-pass result gets a confirming 3rd run before Fox accepts PASS |
| **Intent-debt escalation** | 3rd demo rejection on the same F-id stops auto-`--reconcile`; forces Barbara review or a from-scratch PRD |

---

## Further reading

| Topic | File |
|-------|------|
| Day-to-day how-to | `HOW-TO-USE.md` |
| First hour | `DAY-1.md` |
| Install | `INSTALL.md` |
| Bat-Loop detail | `loop-engineering.md` |
| Fox commands | `fox.md` |
| Autonomy rules | `autonomy.md` |
| Overnight | `loop-patrol.md` |
| Greenfield playbook index | `playbook-index.md` / `playbook-new.md` |
| Brownfield | `playbook-retrofit.md` |
| Feature loop shard | `playbook-feature-loop.md` |
| Team | `team.md` |
| Natural language map | `intents.md` |
| Bruce invocation recipes | this file §18 |
| Domain grill | `playbook-discovery.md` (sub-step 0) + `grill-with-docs` skill |
| Tower / stress-test | `tower-review.md` |
| Edge-case harvest | `playbook-edge-cases.md` |
| Character & cast | `character.md` |

---

**Start now**

```bash
node deploy.mjs
```

Then in Agent:

```
Alfred, I want to build [idea] for [users] — [stack and constraints if you know them].
```
