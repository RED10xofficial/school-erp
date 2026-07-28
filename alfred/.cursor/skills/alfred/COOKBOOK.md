---
load_scope: never-lean
---

# Alfred Cookbook

> **load_scope: never-lean** — LEAN preflight skips this file; use HOW-TO-USE / DAY-1 / playbook shards.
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
9. [Tracks, profiles, and engagement modes](#9-tracks-profiles-and-engagement-modes)
10. [The full pipeline](#10-the-full-pipeline)
11. [Feature loop (build)](#11-feature-loop-build)
12. [Bat-computer, Gatekeeper, Fox](#12-bat-computer-gatekeeper-fox)
13. [Loop engineering (Bat-Loop)](#13-loop-engineering-bat-loop)
13b. [Graph engineering](#13b-graph-engineering)
14. [Overnight patrol](#14-overnight-patrol)
15. [Team mode](#15-team-mode)
16. [Enforcement tiers](#16-enforcement-tiers)
17. [Where files live](#17-where-files-live)
17b. [Project config (`alfred.toml`)](#17b-project-config-alfredtoml)
18. [How Bruce invokes Alfred (complete playbook)](#18-how-bruce-invokes-alfred-complete-playbook)
19. [Recovery and troubleshooting](#19-recovery-and-troubleshooting)
20. [Glossary](#20-glossary)
21. [How to use Alfred (detailed)](#21-how-to-use-alfred-detailed)

---

## 1. What is Alfred?

**Alfred** is a Cursor Agent skill that runs a full software engineering process end to end: discovery, requirements, architecture, contract-first APIs, tests-first implementation, review gates, and production readiness.

You talk in **Agent mode** with natural language. Alfred routes phases, captures your decisions, and executes. You do **not** paste playbook files or memorize shortcut commands.

| Piece | Role |
|-------|------|
| **Alfred skill** | Butler that routes phases, writes docs, runs build loops |
| **Bat-Loop** | Loop-engineering mode — Bruce at 3 gates + commit checkpoint; Alfred owns everything between |
| **Fox (Lucius Fox)** | Silent technical arm — verify, orient, doctor, smoke, CI |
| **Bat-computer** | `alfred-next.mjs` — next step + files to `@` + `preflight.json` |
| **Gatekeeper** | `alfred-gate.mjs` — yaml must match disk; exit 1 on FAIL |
| **project-status.yml** | Project memory: phase, features, sub-steps, tech debt |
| **alfred.toml** | Repo-root project config — all toggles (e2e, gates, patrol, …) |
| **gothamFiles/** | Docs, OpenAPI, design, ADRs, approvals, gate state |
| **Ponytail** | Always-on lean-code rule (`.cursor/rules/ponytail.mdc`) |
| **Code structure** | Portable baseline; tailored to project stack during architecture |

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
Bruce: proceed / I approve / commit / wait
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
| **Vicki Vale** | Research | Market, users, competitors, landscape — optional before FEATURE_LIST | Via Alfred (*research this* / offer after kickoff) |
| **Harper Row (Bluebird)** | Product brief | PRFAQ + Working Backwards narrative — optional before FEATURE_LIST | Via Alfred (*PRFAQ* / *forge the idea*) |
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

### The gates you must say (3 + commit)

| You say | When | Effect |
|---------|------|--------|
| **proceed** / **go** / **yes** | Kickoff debrief · intent lock (sub-step 0 five-bullet reflect-back) · engagement confirm | Alfred writes artifacts / continues |
| **I approve** | Demo per feature | Writes `gothamFiles/.approvals/FN.demo` + `demo_approved: true` |
| **commit** / **I approve** | Sub-step 5.1 after demo (git workspaces) | Fox `--feature-commit`; `git_committed: true` before F(n+1) |
| **wait** | Anytime | Pause the loop |

Everything else Alfred runs. Receipt ≤4 lines. No *Shall I proceed?* between obvious steps when Bat-Loop `auto_proceed` is on. Non-git workspaces skip the commit checkpoint after demo approval.

**Status vs execute:** *What's next?* / *status?* only reports `bruce_next_action` — they never execute. *Continue* / *proceed* executes the next Alfred-owned step.

### What Bruce owns vs Alfred

| Bruce | Alfred |
|-------|--------|
| Describes what he wants | Infers track + engagement mode + workflow profile |
| Approves demos, kickoff, and feature commits | Executes every sub-step |
| *Wait* / *why* / *go deeper* | Pause / explain / upgrade depth |
| *What's next?* / *status?* | Reports gate status + Bruce's next action only |
| *Stress-test this* | Offers Barbara Tower review |
| Overrides in plain English | Never asks Bruce to run scripts or pick menus |

### Risk autonomy (standing order only)

Default: **you** approve every demo.

If you explicitly set a risk-autonomy standing order (`approval_policy = "risk"` + `machine_approval = true`), Alfred may machine-approve **low-risk** features only after every hard gate passes. Auth, billing, PII, migrations, destructive work, medium/high risk, missing evidence, and CONCERNS still stop for you.

### Kickoff debrief (greenfield)

When you describe a project, Alfred delivers:

1. What he understood  
2. Honest opinion (scope, risks, architecture)  
3. Workflow he will follow (track · profile · engagement mode · ceremony tier)  
4. Enforcement tier  
5. Draft `CONSTITUTION.md` principles (Bruce confirms)  
6. *Shall I proceed?* — **waits** before writing `FEATURE_LIST.md`

**Before kickoff approval, Alfred must also lock:**

| Lock | Bruce confirms | Notes |
|------|----------------|-------|
| **Delivery team** | Human count + collaboration: `solo` · `sequential` · `paired` · `parallel_owners` | Untouched solo stub is **not** confirmation (`team.confirmed`) |
| **Production schedule** | ISO go-live date **or** explicit *none* | Dated → back-plan milestone `target_date`s; *none* → propose dates at FEATURE_LIST |
| **Design sources** (UI profiles) | Figma / URL / *none* | Foundation gap until resolved |

No discovery artifacts until you say proceed.

### How Alfred listens (every message)

1. **Natural language routing** (`intents.md`) — *Continue*, *Fix the login bug*, *Production readiness check* (execute); *What's next?* / *status?* (report only)
2. **Concerns capture** (`concerns-capture.md`) — stack/structure declarations recorded same turn
3. **Gap-driven interview** (`adaptive-interview.md`) — infer first; ask only UNKNOWN gaps; `question_count` may be **0**

**Bad:** You said *10 users, cost effective* → Alfred asks *"How many users?"*  
**Good:** Alfred infers monolith + small scale, then asks at most one remaining gap — or drafts docs.

---

## 4. What Alfred includes (features)

### Discovery and planning

- Gap-driven interview (0–10 questions **only for unknowns**)
- Feature list with F-ids, milestones, risk levels — **mandatory**
- Platform baseline pass (auth/RBAC + profile baselines e.g. ingest/webhooks)
- **Domain completeness passes** — associations, workflows, entity surfaces (list/search), role actions, reporting/analytics, compliance when PII
- Constraints, NFR, out-of-scope, open questions
- Optional **Vicki Vale** research → `RESEARCH.md` (never required)
- Optional **Harper Row** PRFAQ → `PRODUCT-BRIEF.md` + `PRFAQ.md` (never required)
- Optional domain grill (`grill-with-docs`) (never required)
- **Supplied PRD path:** gap-scan → optional steps waived (Alfred's opinion) → *proceed* → FEATURE_LIST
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
- Handwritten source files stay at or below 300 lines; generated/vendor/migration files are exempt
- Alfred dynamically tailors `.cursor/rules/code-structure.mdc` globs and UI terminology after the stack is locked
- Component-based UI stacks use one native UI unit per file; projects with schemas use one domain/entity per file
- Schema barrels (`schema/index.ts`) re-export only; they never define schemas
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
- Post-ship planning, tech-debt triage, feature-flag cleanup audit
- Conditional staging UAT checkpoint (web/saas only)
- Cost / budget estimate in architecture (skip for CLI/library)
- Analytics event taxonomy in every PRD (skip for non-user-facing tools)
- Legal / procurement checklist for enterprise / oracle tracks
- Explicit deployment executor docs in CICD — push/tag triggers deploy; Alfred prepares, Bruce configures secrets and pushes

### Parallelism and autonomy

- **Robins** — Task subagent dispatch with file ownership DAG (auto only when `team.collaboration: parallel_owners`)
- **Wave** — ordered parallel task waves under the same parallel_owners rule
- **Patrol** — overnight / headless process loop with budgets and circuit breakers
- **Team mode** — multi-developer lanes from git identity, plus file reservation before a sub-step starts (not just conflict detection after)
- **Fox Lock** — hooks + receipt fingerprint; product/test edits blocked until fresh verify / docs-reconciled when required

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
| Tailwind v4 token discipline | `.cursor/rules/tailwind-design.mdc` |
| Dynamic file/UI-unit/schema boundaries | `.cursor/rules/code-structure.mdc` |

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
| `.cursor/rules/` | Ponytail + Tailwind + code structure |
| `.cursor/hooks/` | Session + yaml + pre-source hooks |
| `scripts/alfred-*.mjs` | Bat-computer, Fox, Gatekeeper, patrol |
| `gothamFiles/` | Docs, gates, approvals |
| `project-status.yml` | Loop state |
| `alfred.toml` | Project config catalog (seeded on install) |

---

## 7. Greenfield — new project

**Mode:** NEW / gotham; assign gotham-lite only at ≤8 features after discovery + all PRDs + architecture + cave PASS.

### Mental model

```
Brief → kickoff debrief → proceed
  → [Vicki research?] → [Harper PRFAQ?] → [grill?]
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

Alfred captures declarations, gap-scans, detects planning lock, delivers kickoff debrief — including team size/collaboration, go-live date or *none*, and design sources on UI profiles.

**3. Confirm team + schedule** (and design sources if asked), then say **proceed** when the plan looks right.

**4. Answer only residual gaps** (one question per turn, or zero).

**5. Phases in order**

| Phase | You do | Alfred produces |
|-------|--------|-----------------|
| **discovery** | Review / fill gaps | `FEATURE_LIST`, `NFR`, `CONSTRAINTS`, `OUT_OF_SCOPE`, `CONSTITUTION` |
| **prd** | Review PRDs | `gothamFiles/docs/features/F*.md` |
| **architecture** | Approve skill + environment manifests | Arch docs, ADRs, manifests |
| **cave inspection** | Fix FAIL items | Gatekeeper PASS |
| **design_system** | Design interview; fix WCAG flags | `DESIGN.md` first, then tokens, DESIGN_SYSTEM, PRODUCT.md |
| **feature_loop** | Demo each feature → **commit** (git) | Code + tests per F-id |
| **done** | Review ship checklist | README, CHANGELOG, RUNBOOK |
| **production_readiness** | Review audit | `PRODUCTION-READINESS.md` |

**6. Approve demos** — test against ACs → **"I approve"**, then **"commit"** (git workspaces) before the next feature.

**7. Production readiness** — Alfred asks after done; say yes anytime.

### F1 — foundation first

F1 is **scaffold only** (monorepo shells, health endpoint, lint/CI stubs, design-system shell). Auth is never folded into F1 — it is a separate feature when the profile requires it.

### Target human turns (Bat-Loop)

Kickoff (1) + demo per feature (N) + commit per feature on git (N) + production readiness (1) ≈ **2N+2**, not dozens of *Shall I proceed?* prompts.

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

## 9. Tracks, profiles, and engagement modes

### Tracks (Alfred infers)

| Track | When | Pipeline |
|-------|------|----------|
| **explore** | Thinking / brainstorm | No yaml writes |
| **bat-signal** | Bug or tiny change (1–3 ACs) | Tests → fix → lint → approve |
| **nano** | ≤1-file edit, ≤2 ACs, no security | No yaml / sub-steps / PRD; lint+typecheck verify only; bypasses planning source lock |
| **gotham-lite** | ≤8 features only after discovery + all PRDs + architecture + cave PASS | Slimmer build ceremony; planning gates and demos remain |
| **gotham** | Default new product | Full discovery → ship |
| **oracle** | GDPR / HIPAA / SOC2 in NFR | Gotham + compliance gaps |

### Workflow profiles (Alfred infers) — Axis A

| Profile | Signals | design_system |
|---------|---------|---------------|
| **saas-web** | SaaS, roles, admin, signup | required |
| **internal-web** | Internal tool | optional |
| **web-app** | Generic web UI | required for public UI |
| **api** | API-only | skip |
| **cli** | CLI | skip |
| **library** | npm package / SDK | skip |
| **mobile** | RN / Flutter / native | required |
| **desktop** | Electron / Tauri / Wails | required |
| **data-platform** | ETL/ELT, warehouse, dbt, pipelines | skip |
| **integration** | Webhooks, vendor wrap, connectors | skip |

Profiles drive **platform baseline features** (e.g. auth + RBAC for saas-web). Alfred proposes missing baselines or parks them in `OPEN_QUESTIONS.md` — never silently omits them.

**Domain completeness** (every domain): after FEATURE_LIST draft, Alfred must fill association / workflow / entity-surface / role-action / reporting sections as triggered — not only noun CRUD. Fox `--clarify` and Gatekeeper block PRD on gaps. Non-F1 PRDs need edge-case harvest before architecture/cave.

### Engagement modes (Alfred infers) — Axis C

Orthogonal to track and profile. Stored as `project.engagement_mode`. See `engagement-modes.md`.

| Mode | When | Intake |
|------|------|--------|
| **greenfield** | New product | discovery pipeline |
| **retrofit** | Existing code / *brownfield* / no FEATURE_LIST | `playbook-retrofit.md` |
| **hybrid** | New surface on legacy | retrofit § Hybrid + LEGACY-BOUNDARY |
| **cr** | Formal change request / SOW | `playbook-change-request.md` |
| **dual-track** | Discover while building | `playbook-dual-track.md` — freeze CONCERNS→FAIL ladder; unlisted post-ship F-ids need CR |
| **migrate** | Migration is the work | `playbook-migration.md` + dry-run/rollback gates |
| **rewrite** | Replatform / strangler | `playbook-replatform.md` + parity gates |
| **bau** | Maintenance / LTS / security·a11y remediation | `playbook-bau.md` |
| **hypercare** | Go-live warranty / first 30 days | `playbook-hypercare.md` |
| **incident** | SEV / outage | `playbook-incident.md` + prior_engagement restore |
| **prototype** | Timeboxed PoC | `playbook-prototype.md` — product paths Fox-locked |

Bruce never picks a mode — natural language only (*change request*, *brownfield*, *freeze M1*, *hypercare*, *goalposts moving*, …). When `engagement_inference.needs_confirm`, Alfred states candidates once and waits — say *proceed* or *engagement is hybrid*.

**Fox teeth (high level):** dual-track freeze offer after 1st `demo_approved`, FAIL after 2nd without freeze; migrate needs dry-run + rollback JSON; rewrite needs `REPLATFORM.md` + parity; hybrid needs `LEGACY-BOUNDARY.md`; prototype product paths Fox-locked until *promote*; incident restores `prior_engagement` after SEV window. Opt-in `client_acceptance` is an engineering stakeholder stamp only — not commercial control.

**Product boundary:** Alfred is a product engineering loop, not RFP/PMO/SAFe/fixed-bid OS. See `OUT_OF_SCOPE.md` / `engagement-modes.md`.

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

- One feature at a time in `feature_loop` — prior feature needs `demo_approved` **and** `git_committed` (git workspaces) before the next starts
- Prefer LEAN activation in build loops; FULL for discovery/architecture
- Attach only Bat-computer preflight files (max 5)
- Cave inspection before feature code
- Open questions must be empty before PRDs and before feature_loop
- Keep handwritten source files ≤300 lines; Alfred tailors UI-unit and schema rules to the selected stack

---

## 11. Feature loop (build)

### Sub-steps (product features)

| Sub-step | Name | Output |
|----------|------|--------|
| **0** | Design prep | PRD `screens:` mapping (React-first when stack is React; no HTML mockups by default) |
| **0.5** | Spike | Spike doc if `risk: high` |
| **1** | OpenAPI | `gothamFiles/openapi/fN.yaml` |
| **2** | Tests | Failing tests per AC |
| **2.5** | E2E | Playwright/Cypress journey tests (web-app only; skip via `e2e_required = false`) |
| **3** | Backend | Code until tests green |
| **3.5** | Observability | Logs/error capture; skipped by default for gotham-lite/bat-signal when configured |
| **4** | Frontend | UI per design + OpenAPI + CONSTRAINTS |
| **4.5** | Code review | Security, contract drift, lint |
| **5** | Demo | You **I approve** → approval file |
| **5.05** | Staging UAT | Conditional smoke check on staging before commit (web/saas) |
| **5.1** | Commit | You **commit** / **I approve** → sync ROADMAP + CHANGELOG → Fox `--feature-commit` → `git_committed: true` |

### Durable demo feedback

If you reject a demo, Alfred classifies the feedback (requirement / design token / architecture / NFR / impl-only), updates the source-of-truth artifact **before** code, reconciles traceability (`Fox --docs-reconciled`), then reworks and re-demos. Fox Lock blocks product/test edits until at least one touched SoT doc is recorded. Rejection ×2 → intent debt; ×3 → escalate (Barbara or from-scratch PRD), not a 4th auto-patch.

### Natural language examples

```
Continue with the auth feature.
Write the API contract for login.
Implement the backend for F2.
Build the UI for the dashboard.
Review F2 before I demo it.
I approve.
commit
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

Trust `orientation.json` → `workflow_current` / `workflow_next` / `bruce_next_action`. Never edit `workflow-track.json` by hand — Fox regenerates it.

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
| `--feature-commit` | Feature commit checkpoint after demo |
| `--rework` / `--docs-reconciled` | Durable demo-feedback rework path |
| `--cr-init` / `--cr-approve` | Change-request packets under freeze |
| `--client-accept` | Opt-in client acceptance stamp |
| `--demo-pack` / `--environment-scan` | Demo packaging / environment checklist |
| `--who` / `--team-status` | Team mode identity |
| `--reserve` / `--release` | File reservation before sub-step 3/4 in team mode |
| `--secret-scan` | Repo-wide secret scan — cave inspection + pre-commit |
| `--license-check` | Dependency license compliance alongside CVE audit |
| `--headless --once` | One patrol iteration prep |

**Fox Lock:** Cursor hooks + receipt fingerprint — no PASS without fresh verify / spot-verify; product/test edits denied during planning and until docs-reconciled after demo rejection. **Alfred infrastructure is read-only** when `protect_alfred_infra = true` (default) — agents edit `alfred.toml`, `project-status.yml`, `gothamFiles/`, and product paths only; never `.cursor/skills/alfred`, hooks, or `scripts/alfred-*`. Task-level `auto_commit` (Conventional Commits) is separate from the feature commit gate.

Bruce hears: *"I've asked Fox to verify the cave"* — not the command names.

### Cursor hooks

| Hook | Effect |
|------|--------|
| `sessionStart` | Injects Alfred context + Bat-computer output |
| `postToolUse` on `project-status.yml` | Reminds next + gate |
| `alfred-pre-source` | **Denies** product/scaffold edits during planning phases; **denies** Alfred infrastructure edits (default) |

---

## 13. Loop engineering (Bat-Loop)

Bat-Loop is Alfred’s adoption of loop-engineering primitives (automations, worktrees, skills, MCP, sub-agents, memory, hard stops) mapped onto the Gotham cast.

## 13b. Graph engineering

**Loop** = one feedback cycle. **Graph** = many loops watching each other so Fox-green cannot drift from what Bruce will reject.

Bruce stays **product owner** — brief in, demo approve/reject out. Alfred chooses loop **and** graph; Bruce never picks a mode.

| Layer | What it does |
|-------|----------------|
| Operational | Patrol / auto_proceed |
| Quality | Fox gates, AC coverage, spot-verify |
| Governance | Intent debt, SoT reconcile after rejection |
| Audit | Solstice + held-out benchmark (frozen anchors) |

**Before demo:** Fox `--graph-check` → `graph_pre_demo.pre_demo_ready: true`. If not ready, Alfred Receipt `Blocker: graph — …` and fixes internally — do not invite Bruce yet.

### Enterprise graph habits (portable)

Alfred stamps every Wave/Robin/gate node with a correlation spine so fan-out stays auditable:

| Field | Meaning |
|-------|---------|
| `graph_id` | Feature (or `project`) |
| `run_id` | Stable for the feature patrol |
| `node_id` | Task / Robin / gate |
| `node_kind` | `agent` · `deterministic` · `router` · `join` · `human` |

| Habit | How Alfred does it |
|-------|--------------------|
| Org ownership | Default mandates in code; optional `gothamFiles/.gate/org-graph.yml` (stub: `templates/org-graph.yml.stub`) |
| Spawn policy | Robins cannot nest Robins; timeout → sequential fallback |
| Per-node budget | `graph_node_token_budget` (default 80000) — soft warn in telemetry |
| Strict owns | `graph_org_strict = true` blocks file_locks outside mandate |

Config: `graph_engineering = true` (default). Detail: `graph-engineering.md`.

### Bruce’s 3 gates (+ commit checkpoint)

| # | Moment | Bruce says |
|---|--------|------------|
| 1 | Intent freeze | *proceed* / *go* (kickoff) |
| 2 | Spec freeze | *proceed* (sub-step 0 five-bullet reflect-back) |
| 3 | Verification | *I approve* (demo) |
| — | Commit checkpoint (5.1, git only) | *commit* / *I approve* |

In git workspaces: **F1 demo → F1 commit → F2…**. Commit gate is never skipped when git is available.

### One loop cycle (one sub-step)

1. Fox `--orient` → read `orientation.json` (state) + `preflight.json` (files/playbook only)  
2. Alfred acts — playbook shard + max 5 files  
3. Fox verify + phase gates  
4. yaml → `alfred-next` → `alfred-gate` → session-digest  
5. If `auto_proceed` and PASS → next bounded step  
6. Stop at approval · commit boundary · risk · budget · STUCK · POOR · discovery cap · executor/no-progress ×3  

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
- Start F(n+1) while F(n) lacks `git_committed: true` (git workspaces)  
- Patch code before updating SoT docs on durable demo feedback  
- Retry code when failure layer is intent/spec  
- Claim PASS without fresh Fox verify evidence  
- Treat *What's next?* as permission to execute  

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

Missing or non-executable adapter is a blocking state: `Blocker: patrol executor not configured`. Alfred does not claim an overnight run started.

### Interactive fallback

Fox `--headless --once` prepares one iteration but is not an autonomous runner. Cursor `/loop` may continue supervised work, but it does not satisfy a headless request.

### Morning ritual

Open Agent → *Where were we?* → review Receipt / STATE → demo → **I approve**.

---

## 15. Team mode

Activates when team size > 1 or `project.team.mode: team`. Greenfield kickoff must confirm `team.confirmed` with collaboration mode.

- Fox registers developers from `git log` / `git config` — **no membership questionnaire**  
- Lead owns F1 and shared OpenAPI; assigns features after architecture  
- Each developer’s session filters to their lane (`--who`)  
- Parallel Robins/Wave only when Bruce confirmed **`parallel_owners`** (+ config); `solo` / `paired` / `sequential` stay sequential  
- Parallel human lanes after F1 `demo_approved` + contract locked  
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
| **2 — Build gate (default `mandatory`)** | Full Gatekeeper in `feature_loop` / `design_system`; yaml knobs: `feature_loop_gate = mandatory\|soft\|off` | Coding |
| **3 — Strict (optional)** | `enforcement = "strict"` promotes CONCERNS→FAIL; git pre-commit `--strict` and/or CI `--verify --strict` | Agent skips gates repeatedly |

```bash
# Tier 3 optional
node scripts/alfred-hooks.mjs install
```

The safe installer preserves and uses the active Git hooks path; do not set `core.hooksPath` manually afterward.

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
alfred.toml                 ← project config (all toggles — edit here)
project-status.yml
scripts/alfred-*.mjs        ← read-only to agents when protect_alfred_infra = true
.cursor/rules/ponytail.mdc
.cursor/hooks.json
```

### Project artifacts

```
gothamFiles/
  .approvals/       ← FN.demo
  .gate/            ← preflight, orientation, STATE, verify-last, guardrails
  .alfred/          ← custom.user.toml (personal, gitignored) only
  docs/             ← FEATURE_LIST, NFR, ARCHITECTURE, features/, adr/
  openapi/          ← f1.yaml, f2.yaml, …
  design/           ← optional refs
```

### What agents may edit (default)

| Zone | Examples | Notes |
|------|----------|-------|
| **Repo root product** | `src/`, `package.json`, `alfred.toml`, tests, `e2e/` | Product paths still Fox-locked until PRD + cave PASS |
| **gothamFiles/** | PRDs, architecture, OpenAPI, `.gate/` | Always allowed during planning |
| **Alfred deploy (protected)** | `.cursor/skills/alfred`, `.cursor/hooks`, `scripts/alfred-*` | Denied when `protect_alfred_infra = true` |

Alfred changes settings by editing **`alfred.toml`** — never `package.json` test scripts or hook files.

---

## 17b. Project config (`alfred.toml`)

**One file at repo root** lists every Alfred toggle with inline comments. Install seeds it from `templates/alfred.toml.stub`; re-run install merges **missing keys only** (your values are preserved).

```bash
node .cursor/skills/alfred/install.mjs --install
```

### Merge order (later wins)

```
alfred.toml                       ← single source of truth (repo root)
gothamFiles/.alfred/custom.user.toml   ← gitignored personal overrides
```

Legacy `gothamFiles/.alfred/custom.toml` is still read if present (lowest priority) — delete it.

### Common toggles

| Key | Default | Effect |
|-----|---------|--------|
| `e2e_required` | `false` | E2E sub-step 2.5; set `true` for web-app E2E |
| `laptop_mode` | `true` | Skip per-edit verify during scaffold; demo gates stay strict |
| `protect_alfred_infra` | `true` | Fox Lock denies edits to deployed Alfred paths |
| `smoke_required` | `true` | Demo blocked without smoke pass |
| `coverage_required` | `true` | Coverage below TEST_STRATEGY → CONCERNS/FAIL |
| `impeccable_required` | `true` | Impeccable on UI steps (auto-off api/cli/library) |
| `skip_observability_lite` | `true` | Skip sub-step 3.5 on gotham-lite / bat-signal |
| `auto_commit` | `true` | Auto-commit after demo approval (sub-step 5.1) |
| `headless_patrol` | `false` | Overnight patrol (standing order) |
| `fox_lock` | `true` | PRD required before product code |
| `graph_engineering` | `true` | Graph-check before demo |
| `stress_review` | `on_request` | Barbara Tower review cadence |

The stub file groups **all** keys: testing gates, loop/graph, Wave/Robin, patrol budgets, team mode (commented optional keys), license policy, perf regression overrides. Open `alfred.toml` to browse — every key has a comment.

### How Bruce changes config

| You say | Alfred does |
|---------|-------------|
| *Turn off e2e* / *disable e2e* / *no e2e* | `e2e_required = false` in **`alfred.toml`** |
| *Turn on e2e* | `e2e_required = true` in **`alfred.toml`** |
| *Change Alfred settings* / *show config* | Edit or summarize keys in **`alfred.toml`** — never scripts |
| *Overnight* / *headless* | `headless_patrol = true` in **`alfred.toml`** (+ patrol executor) |

You may also edit `alfred.toml` directly in the repo.

**Full key reference:** `fox.md` § Custom config · stub: `.cursor/skills/alfred/templates/alfred.toml.stub`

---

## 18. How Bruce invokes Alfred (complete playbook)

**Rule:** speak natural English. Never memorize script names. Alfred reads `intents.md` every turn and routes.

Quick index:

| Goal | Jump to |
|------|---------|
| Project config / turn off e2e | [17b alfred.toml](#17b-project-config-alfredtoml) |
| Landscape research before features | [18.1 Vicki Vale](#181-vicki-vale--research-optional) |
| Product brief / PRFAQ before features | [18.2 Harper Row](#182-harper-row--prfaq-optional) |
| Grill domain + edge cases → FEATURE_LIST | [18.3 Grill](#183-grill-an-idea-grill-with-docs) |
| Kill/keep the product idea fast | [18.4 Stress-test idea](#184-stress-test-the-idea-barbara--tower) |
| Stress-test stack / architecture | [18.5 Stress-test tech](#185-stress-test-the-stack--architecture) |
| Explore without writing docs | [18.6 Explore](#186-explore--compare-options) |
| Full product build | [18.7 Kickoff & greenfield](#187-kickoff--greenfield) |
| Existing repo | [18.8 Brownfield](#188-brownfield--retrofit) |
| CR / dual-track / migrate / rewrite / … | [18.8a Engagement modes](#188a-engagement-modes) |
| Bug / tiny fix | [18.9 Bat-signal & nano](#189-bat-signal--nano) |
| Build a feature | [18.10 Feature loop](#1810-feature-loop--build-commands) |
| Parallel work | [18.11 Robins & Wave](#1811-robins--wave) |
| Overnight | [18.12 Patrol](#1812-overnight--headless-patrol) |
| Team | [18.13 Team](#1813-team-mode) |
| Scope change | [18.14 Pivot](#1814-scope-change--pivot) |
| Ship / audit | [18.15 Ship](#1815-ship--production-readiness) |
| Design craft | [18.16 Impeccable](#1816-impeccable--design-craft) |
| Tooling / MCP | [18.17 Environment](#1817-environment--skills--mcp) |
| Spec drift | [18.18 Reconcile](#1818-spec-sync--reconcile) |
| Voice / brevity | [18.19 Voice modes](#1819-voice--brevity) |
| Full phrase cheat sheet | [18.20 Cheat sheet](#1820-full-phrase-cheat-sheet) |

---

### 18.1 Vicki Vale — research (optional — never mandatory)

**What it is:** Investigative **landscape research** — users, market, competitors, regulatory hints — before FEATURE_LIST. Vicki advises; Alfred writes `RESEARCH.md` and asks Bruce **one question at a time** for gaps.

**When Alfred offers:** After kickoff *proceed*, when brief lacks users/market context or domain is unfamiliar.

**How Bruce invokes it:**

```
Research this before we lock features.
Investigate the market for [idea].
What's out there for [problem space]?
Yes — ask Vicki to investigate.
Skip research.
```

**What Alfred does:**

1. Loads `playbook-vicki-vale.md`
2. Optional Fox `--research` lanes
3. Web search when useful
4. Briefs **Vicki Vale** (Task or labelled block)
5. Writes `gothamFiles/docs/RESEARCH.md`
6. Sets `phases.discovery.vicki_research: done` (or `skip` via Fox override)

**Skip:** *skip research* → `node scripts/alfred-fox.mjs --workflow-override --step vicki_research --value skip`

---

---

### 18.2a Supplied PRD / requirements (FEATURE_LIST mandatory)

**When:** Bruce pastes or attaches a PRD, feature spec, or requirements document at kickoff.

**Alfred does:**
1. Writes `gothamFiles/docs/SUPPLIED-REQUIREMENTS.md`
2. Gap-scans users, features, ACs, scope, constraints
3. If **sufficient:** *"Master Bruce — your requirements cover the ground. In my opinion Vicki, Harper, and grill are unnecessary. Say **proceed** to draft FEATURE_LIST, or research / PRFAQ / grill if you still want them."*
4. On **proceed** → `FEATURE_LIST.md` (F1 foundation + product features) — **never skipped**
5. If **gaps** → one question per turn; optional steps only if needed

```
Here are my requirements: [paste]
Proceed — create the feature list from my PRD.
```

---

### 18.2 Harper Row — PRFAQ (optional — never mandatory)

**What it is:** **Working Backwards** — press release + FAQ + one-page product brief — before FEATURE_LIST. Harper forges narrative; Alfred persists artifacts and asks Bruce one question at a time.

**When Alfred offers:** Vision is clear but not yet structured into buildable features.

**How Bruce invokes it:**

```
Draft a PRFAQ before features.
Forge the idea into a product brief.
Working backwards — press release first.
Yes — ask Harper for the brief.
Skip PRFAQ.
```

**What Alfred does:**

1. Loads `playbook-harper-row.md`
2. Uses `RESEARCH.md` if Vicki ran
3. Briefs **Harper Row**
4. Writes `gothamFiles/docs/PRODUCT-BRIEF.md` + `gothamFiles/docs/PRFAQ.md`
5. Sets `phases.discovery.harper_prfaq: done` (or skip)

**Skip:** `--workflow-override --step harper_prfaq --value skip`

---

### 18.3 Grill an idea (`grill-with-docs`)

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
2) Vicki research (optional) → RESEARCH.md
3) Harper PRFAQ (optional) → PRODUCT-BRIEF + PRFAQ
4) Grill with grill-with-docs → EDGE_CASES + sharper terms
5) FEATURE_LIST draft
6) Stress-test the idea (Barbara) once → lock FEATURE_LIST
7) Proceed to PRDs
```

---

### 18.4 Stress-test the idea (Barbara / Tower)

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

After the FEATURE_LIST draft and before its approval, Alfred may say once:

> *Shall I ask Barbara to stress-test the idea before we lock the feature list?*

You reply: **yes** / **skip** / **wait**.

**Config** (`alfred.toml` → `stress_review`):

| Value | Behavior |
|-------|----------|
| `on_request` | **Default** — one post-FEATURE_LIST offer and one architecture/ADR-lock offer; always available when you ask |
| `idea` | Emphasize the post-FEATURE_LIST checkpoint |
| `architecture` | Emphasize the architecture/ADR checkpoint |

**You never name Barbara.** Say *stress-test* / *poke holes*.

---

### 18.5 Stress-test the stack / architecture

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

### 18.6 Explore / compare options

**No yaml, no FEATURE_LIST** — thinking only.

```
I'm thinking about X vs Y — explore the options.
Not sure if we should build a SaaS or an internal tool — pros and cons.
What if we used Cloudflare Workers instead of a VPS?
Map the codebase / what's in this repo.
```

Alfred uses `playbook-explore.md`. When you pick one option, say *proceed* / *let's build X* to enter discovery. Map → Fox `--map` → `MAP-REPORT.md`.

---

### 18.7 Kickoff & greenfield

```
Alfred, I want to build [idea] for [users]. Stack: […]. Constraints: […].
What's your opinion, and how are we going to do this?
```

Alfred → kickoff debrief (team · schedule · design sources · CONSTITUTION) → **Proceed, Master Bruce?** → you say **proceed**.

Confirm before proceed when asked:

| You say | Locks |
|---------|-------|
| *solo* / *three of us* / *parallel feature ownership* | `team.confirmed` + collaboration mode |
| *ship by 2026-09-01* / *none* / *no deadline* | `schedule.resolved` |
| *Figma …* / *no design yet* / *none* | Design sources on UI profiles |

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

### 18.8 Brownfield / retrofit

```
Alfred — this is an existing codebase. Survey it and set up the loop.
Alfred — retrofit: map reality into project-status and docs.
```

Fox `--context` on first session → `PROJECT-CONTEXT.md`. Large repos get chunked survey / `--map`.

---

### 18.8a Engagement modes

Alfred infers Axis C (`engagement_mode`) from language — you never pick a menu. Ambiguous? Alfred states candidates once; you *proceed* or *engagement is hybrid*.

| You say | Mode |
|---------|------|
| *change request* / *CR-* / *SOW delta* | **cr** |
| *dual-track* / *goalposts moving* / *build while discovering* | **dual-track** → freeze M1 after first ship |
| *schema/data migration* / *backfill* | **migrate** |
| *rewrite* / *replatform* / *strangler* | **rewrite** |
| *wrap legacy* / *new app on old API* | **hybrid** |
| *BAU* / *LTS* / *triage* | **bau** |
| *hypercare* / *go-live support* | **hypercare** |
| *SEV* / *outage* / *incident* | **incident** |
| *prototype* / *PoC* / *throwaway* | **prototype** |
| *client accepted* | Opt-in `client_acceptance` stamp |

See §9 and `engagement-modes.md` for Fox teeth (freeze→CR, LEGACY-BOUNDARY, REPLATFORM, etc.).

---

### 18.9 Bat-signal & nano

**Bat-signal** (bug / small change):

```
Fix the login redirect — users land on a blank page after OAuth.
There's a regression on checkout total.
Hotfix: session timeout is wrong.
```

Loop: repro → failing test → fix → Fox verify → **I approve**. Max 5 iterations.

**Nano** (≤1 file, ≤2 ACs, no security): Alfred auto-detects; **no yaml / sub-steps / PRD**; lint+typecheck only; bypasses planning source lock. You usually just describe the one-liner.

---

### 18.10 Feature loop / build commands

| You say | Alfred does |
|---------|-------------|
| *Continue with F2* / *Continue with auth* | Lowest incomplete sub-step |
| *Write the API contract for login* | Sub-step 1 OpenAPI |
| *Write tests first for auth* | Sub-step 2 |
| *Implement the backend* | Sub-step 3 |
| *Build the UI for the dashboard* | Sub-step 4 |
| *Review F2 before I demo it* | Sub-step 4.5 |
| *I approve* | Demo file + `demo_approved` |
| *commit* / *I approve* (at commit gate) | Fox `--feature-commit` + `git_committed` |
| *The button should be primary / change the AC…* | Durable feedback → update SoT → rework → re-demo |
| *Wait* | Pause |

Gates you still own: kickoff **proceed**, intent-lock **proceed**, demo **I approve**, feature **commit** (git).

---

### 18.11 Robins & Wave

Alfred often **offers** when parallel work is safe **and** collaboration is `parallel_owners`:

> *The Robins are available, Master Bruce. Shall I brief them?*

```
Yes — dispatch the Robins.
Can we parallelize?
Brief Robins manually.          ← fallback: you paste briefs yourself
```

Default path: `robins-auto.md` (Task subagents). Wave / auto-Robin only when Bruce confirmed **`parallel_owners`** (+ config); solo / paired / sequential stay sequential.

---

### 18.12 Overnight / headless patrol

```
Overnight — finish F3 through sub 4.
Run overnight on F2.
Headless patrol until demo.
Unattended until backend is green.
```

Alfred sets `headless_patrol` and runs `alfred-patrol.mjs` only when an executor is configured. Missing executor → `Blocker: patrol executor not configured`. **Stops before demo** — morning: *Where were we?* → **I approve**.

---

### 18.13 Team mode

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

### 18.14 Scope change / pivot

```
Drop F3.
Add a billing feature to the list.
Change direction — we need SSO instead of password auth.
Go back to F2 / revive F4 / undo that pivot.
How did we get here? / show pivot history / pivot log
```

Destructive drops need your confirm. Logged in `PIVOT-LOG.md`.

---

### 18.15 Ship / production readiness

```
Wrap up the project.
Production readiness check?
Can you do a production readiness audit?
Yes — run Solstice.                 ← after Alfred suggests at done
```

Alfred may offer Solstice at **done**. You can ask anytime.

**Deployment trigger:** `CICD.md` documents the exact pipeline. A push to the deploy branch or a `v*` tag triggers the deploy executor command (e.g. `fly deploy`, `wrangler deploy`). Alfred writes the pipeline; Bruce configures cloud secrets and pushes the tag.

**Oracle (compliance):** if NFR has GDPR/HIPAA/SOC2, track becomes `oracle`. Or:

```
Shall I call Oracle? / run a compliance gap analysis
```

---

### 18.16 Impeccable / design craft

Usually automatic on UI projects (`impeccable_required`, default on). You can also pull:

```
Shape the dashboard with Impeccable.
Audit this screen for slop / WCAG.
Critique the settings page before demo.
```

Alfred runs shape (sub-step 0) → audit (before frontend done) → critique (before demo); Fox stamps for design-gate.

---

### 18.17 Environment / skills / MCP

```
Find skills for our stack.
Approve the skill manifest.
Alfred environment / environment setup / what MCP do we need?
What tools are missing?
```

Skill procurement at architecture; environment procurement after manifest → `ENVIRONMENT-MANIFEST.yml`. Bruce installs some MCP/plugins in Cursor Settings; Alfred installs what it owns after *proceed*.

---

### 18.18 Spec sync / reconcile

```
Spec drift / out of sync / reconcile spec
Track this in GitLab / create issues
```

Fox `--reconcile` / `--tasks-export`. After a rejected demo, Alfred updates SoT first; Fox `--docs-reconciled` unlocks product/test edits, then rework + re-demo.

---

### 18.19 Voice / brevity

| You say | Effect |
|---------|--------|
| *Talk less* / *Receipt only* | Alfred stays ≤4 line Receipts |
| *Why?* / *explain* / *go deeper* | `why-mode.md` — fuller explanation |
| *caveman mode* / *talk like caveman* | Caveman skill (token-compressed); *stop caveman* / *normal mode* to exit |
| *Wait* / *hold* / *stop* | Pause loop |

Alfred’s default voice stays butler (Master Bruce) — Caveman is opt-in.

---

### 18.20 Full phrase cheat sheet

| Phrase | Route |
|--------|-------|
| *Alfred ready* | Install / onboard |
| *Alfred* / *hello* | Orient |
| *What's next?* / *status?* / *What do I do next?* | Report `bruce_next_action` only — **no execute** |
| *Continue* / *Proceed* | Execute next Alfred-owned step |
| *Where were we?* | Recap |
| *Proceed* / *go* / *yes* | Kickoff / intent lock / engagement confirm |
| *I approve* | Demo gate (or commit gate when prompted) |
| *commit* | Feature commit checkpoint (git) |
| *Wait* | Pause |
| *Why …?* | Why-mode |
| *solo* / *three of us* / *parallel feature ownership* | Team lock |
| *ship by …* / *none* / *no deadline* | Schedule lock |
| *Here are my requirements* / pasted PRD | Gap-scan → opinion on optional steps → *proceed* → FEATURE_LIST |
| *PRFAQ* / *product brief* / *forge the idea* | Harper Row → PRFAQ |
| *Skip research* / *skip PRFAQ* | Fox workflow override |
| *Grill … grill-with-docs* / *domain grill* | Discovery grill + EDGE_CASES |
| *Stress-test the idea* / *poke holes in my idea* | Tower idea |
| *Stress-test the stack/architecture* | Tower technical |
| *Explore* / *thinking about* / *pros and cons* | Explore (no yaml) |
| *Map the codebase* | Fox map |
| *Fix the bug* / *hotfix* / *regression* | Bat-signal |
| *Continue with F2* / *backend* / *UI* / *tests* | Feature sub-step |
| *change request* / *CR-* / *SOW* | Engagement **cr** |
| *dual-track* / *goalposts moving* / *freeze M1* | Dual-track + freeze |
| *schema/data migration* / *rewrite* / *wrap legacy* | migrate / rewrite / hybrid |
| *BAU* / *LTS* / *hypercare* / *SEV* / *prototype* | Other engagement modes |
| *client accepted* | Opt-in client acceptance stamp |
| *Overnight* / *headless* | Patrol |
| *Parallelize* / *dispatch Robins* | Robins (needs `parallel_owners`) |
| *Drop F3* / *pivot* / *revive* | Scope-change |
| *Pivot log* / *how did we get here* | Pivot history |
| *Team status* / *Assign F3 to …* | Team |
| *Production readiness* | Solstice |
| *Environment setup* / *what MCP* | Environment procurement |
| *Spec drift* / *reconcile* | Fox reconcile / docs-reconciled |
| *Turn off e2e* / *disable e2e* | `e2e_required = false` in `alfred.toml` |
| *Change Alfred settings* / *show config* | Edit / summarize `alfred.toml` |
| *Talk less* | Receipt mode |
| *Caveman mode* | Caveman skill |

### Declarations (any phase — captured same turn)

No special command — just state facts:

```
I'm using React, Node, Express, Tailwind in a monorepo.
No mobile in v1. GDPR required.
10 users, cost effective.
Three developers — parallel feature ownership.
Ship by 2026-09-01 — or none.
```

Alfred writes CONSTRAINTS / NFR / yaml immediately and does not re-ask.

### Session control (gates you must remember)

| Gate | Say |
|------|-----|
| Intent / kickoff | **proceed** |
| Demo | **I approve** |
| Feature commit (git) | **commit** / **I approve** |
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
| Agent edited Alfred scripts instead of config | Say *turn off e2e* — Alfred must edit `alfred.toml`, not `package.json` or hooks |
| Missing config keys after upgrade | `node .cursor/skills/alfred/install.mjs --install` merges stub keys |

---

## 20. Glossary

| Term | Meaning |
|------|---------|
| **Alfred** | Loop butler skill + orchestrator |
| **Bruce** | You — intent + approval gates |
| **Fox** | Silent verifier / orient / doctor |
| **alfred.toml** | Repo-root config catalog — e2e, gates, patrol, graph, team |
| **protect_alfred_infra** | When true (default), Fox Lock denies agent edits to `.cursor/skills/alfred`, hooks, `scripts/alfred-*` |
| **e2e_required** | Project-wide E2E sub-step 2.5 toggle for web-app (`alfred.toml`) |
| **Bat-Loop** | Loop engineering with 3 Bruce gates + commit checkpoint |
| **Fox Lock** | Hooks + receipt fingerprint; blocks dishonest PASS / premature product edits / Alfred infra edits |
| **Bat-computer** | `alfred-next.mjs` + preflight |
| **Gatekeeper** | `alfred-gate.mjs` — yaml ↔ disk |
| **Cave inspection** | Readiness gate before feature_loop |
| **feature_loop** | Per-feature sub-steps 0–5.1 |
| **demo_approved** | You tested and said *I approve* |
| **git_committed** | Feature commit checkpoint passed (`Fox --feature-commit`) |
| **bruce_next_action** | What *you* must say/do next; *What's next?* reports this only |
| **engagement_mode** | Axis C: greenfield / retrofit / hybrid / cr / dual-track / migrate / rewrite / bau / hypercare / incident / prototype |
| **team.confirmed** | Kickoff lock — human count + collaboration mode confirmed |
| **parallel_owners** | Collaboration mode that allows auto Robins/Wave |
| **schedule.resolved** | Kickoff lock — go-live date or explicit *none* |
| **Durable demo feedback** | Classify rejection → update SoT → docs-reconciled → rework → re-demo |
| **client_acceptance** | Opt-in engineering stakeholder stamp — not commercial control |
| **LEAN / FULL** | Token-optimal vs full planning activation |
| **preflight.json** | Max 5 `@` files + skills for this turn |
| **Robin** | Parallel Task subagent (`node_kind: agent`; no nested spawn) |
| **graph_id / run_id / node_id** | Correlation spine on every graph node / gate artifact |
| **node_kind** | `agent` · `deterministic` · `router` · `join` · `human` |
| **org-graph** | Ownership mandates (`org-graph.yml` or defaults) |
| **graph_node_token_budget** | Soft per-node token cap (default 80000) |
| **Tower review** | Barbara stress-test before lock |
| **Vicki Vale** | Optional landscape research before FEATURE_LIST |
| **Harper Row** | Optional PRFAQ / product brief before FEATURE_LIST |
| **Domain grill** | `grill-with-docs` — deep interview + EDGE_CASES before FEATURE_LIST |
| **Domain completeness** | Associations, workflows, list/search surfaces, role actions, reporting — or deferral before FEATURE_LIST approval |
| **EDGE_CASES.md** | Harvested edges from grill; feed PRD `[edge case]` ACs |
| **gotham / bat-signal / oracle** | Tracks |
| **RETROFIT** | Brownfield engagement / mode |
| **Patrol** | Overnight deterministic loop |
| **Ponytail** | Minimal-diff coding rule |
| **Receipt** | ≤4 line status after Alfred acts |
| **Sign** | Guardrails failure memory entry |
| **Ceremony tier** | `lite` / `standard` / `enterprise` — scales documentation depth by FEATURE_LIST size, independent of workflow profile |
| **File reservation** | Fox reserves a sub-step's declared files before writing, in team mode, to prevent same-file collisions before they happen |
| **Flaky-test guard** | A fail-then-pass result gets a confirming 3rd run before Fox accepts PASS |
| **Intent-debt escalation** | 3rd demo rejection on the same F-id stops auto-`--reconcile`; forces Barbara review or a from-scratch PRD |

---

## 21. How to use Alfred (detailed)

This section is the practical companion to the rest of the cookbook. It tells you what to type, what to expect, and what you still own.

### 21.1 Installation

**Recommended path — portable bundle:**

1. Copy the `alfred/` folder from the maker repo into your project root.
2. From inside the `alfred/` folder:

```bash
node deploy.mjs
```

3. Reload Cursor.
4. In Agent mode, say: **`Alfred ready`**

`deploy.mjs` installs the skills, rules, hooks, scripts, and `gothamFiles/` scaffolding. In a consumer project it removes the `alfred/` folder after install; in the maker repo it stays.

**Alternative:**

```bash
node .cursor/skills/alfred/install.mjs --install
```

Or just say **Alfred ready** and Alfred runs it.

### 21.2 The gates you must remember

| Gate | Say | When |
|------|-----|------|
| **proceed** | *proceed* / *go* / *yes* | Kickoff debrief; intent lock (sub-step 0 five-bullet reflect-back) |
| **I approve** | *I approve* | After demoing a feature |
| **commit** | *commit* / *I approve* | After demo, before next feature (git workspaces) |
| **wait** | *wait* / *hold* | Anytime you want to pause |

Everything else is optional natural language. Alfred routes through `intents.md` every turn. *What's next?* reports only — it does not execute.

### 21.3 Starting a project

Open a new chat in Agent mode and describe the project in plain English. Include whatever you already know — stack, users, constraints, scale, compliance needs, team size, and go-live date (or *none*).

```
Alfred, I want to build a cost-effective task tracker for about 10 users on our team.
We're using React, Node, Express, Tailwind in a monorepo. Feature-sliced frontend,
modular monolith backend, Zustand for state. No mobile in v1.
Three of us — sequential for now. No hard go-live date.
```

Alfred will:

1. Capture your declarations (stack, scale, constraints) into `CONSTRAINTS.md` and `NFR.md`.
2. Gap-scan for anything still unknown — including team collaboration and schedule.
3. Ask **one question per turn** only for unknowns — or zero if he can infer enough.
4. Deliver a kickoff debrief with: what he understood, risks, workflow, tier, and draft CONSTITUTION.
5. Ask: *Shall I proceed?*

Say **proceed**. Alfred then writes `FEATURE_LIST.md`, `NFR.md`, `CONSTRAINTS.md`, `OUT_OF_SCOPE.md`, `OPEN_QUESTIONS.md`, and `CONSTITUTION.md`.

### 21.4 The full lifecycle

After kickoff, Alfred runs phases in order. You mostly review and hit the gates (proceed · I approve · commit).

| Phase | What you do | What Alfred produces |
|-------|-------------|----------------------|
| **discovery** | Review, answer residual gaps | `FEATURE_LIST`, `NFR`, `CONSTRAINTS`, `OUT_OF_SCOPE`, `CONSTITUTION` |
| **prd** | Review PRDs | `gothamFiles/docs/features/F*.md` per feature |
| **architecture** | Approve skill + environment manifests | `ARCHITECTURE`, `DATABASE`, `CICD`, `OBSERVABILITY`, `SECURITY`, `TEST_STRATEGY`, `DX_SETUP`, `SKILL-MANIFEST`, `ENVIRONMENT-MANIFEST` |
| **cave inspection** | Fix any FAIL items | Gatekeeper PASS verdict |
| **design_system** | Design interview; fix WCAG flags | `DESIGN.md`, `DESIGN-TOKENS`, `DESIGN_SYSTEM`, `PRODUCT.md` |
| **feature_loop** | Demo + commit each feature | Code + tests per F-id |
| **done** | Review ship checklist | `README`, `CHANGELOG`, `RUNBOOK`, `DEPENDENCY_AUDIT` |
| **production_readiness** | Review audit | `PRODUCTION-READINESS.md` |

Say **continue** or **proceed** at any point and Alfred executes the next incomplete sub-step. Do not say *continue* when you mean *what's next* — see below.

### 21.5 Building a feature

During `feature_loop`, Alfred runs sub-steps in order for each feature. You can be specific or vague:

```
Continue with F2.
Implement the backend for login.
Build the UI for the dashboard.
Review F2 before I demo it.
I approve.
commit
```

Alfred resolves the F-id and picks the lowest incomplete sub-step. The loop is:

1. Design prep (sub-step 0) — five-bullet reflect-back → *proceed*, then screen mapping
2. Spike (0.5) — only if risk is high
4. OpenAPI contract (1)
5. Tests first (2)
6. E2E journeys (2.5) — web-app only; skip with `e2e_required = false` in `alfred.toml`
7. Backend (3)
8. Observability wiring (3.5)
9. Frontend (4)
10. Code review (4.5)
11. Demo (5) — you say **I approve**
12. Optional staging UAT (5.05) — for web/saas with staging
13. Commit (5.1) — you say **commit**; Alfred syncs ROADMAP + CHANGELOG; Fox `--feature-commit`; then next feature

If you reject a demo: Alfred updates the source-of-truth doc first, reconciles, then reworks — never code-before-docs.

### 21.6 What you own vs what Alfred owns

| You own | Alfred owns |
|---------|-------------|
| Intent and product decisions | Routing, docs, implementation, tests |
| Gates: proceed, I approve, commit, wait | Every sub-step between gates |
| Cloud secrets, production pushes, legal review | Writing the CICD pipeline, runbooks, checklists |
| Real stakeholder UAT | Staging smoke checklist and verification scripts |
| Final demos | Code, tests, lint, security review |

Alfred never pushes to production or signs legal documents. He prepares the path and records what you decide.

### 21.7 Common phrases and what they do

| Phrase | Alfred does |
|--------|-------------|
| *Where were we?* / *status?* | Recaps current phase, next step, blockers, and your next action |
| *What's next?* | Tells you **your** next action — does not execute work |
| *Continue* / *proceed* | Executes the next incomplete sub-step |
| *Fix the login bug* | Enters bat-signal: repro → failing test → fix → verify → I approve |
| *Stress-test the idea* | Offers Barbara Tower review |
| *Stress-test the architecture* | Offers technical Tower review |
| *Overnight — finish F3 through sub 4* | Sets up headless patrol (requires configured executor) |
| *Turn off e2e* / *disable e2e* | Sets `e2e_required = false` in `alfred.toml` |
| *Change Alfred settings* | Edits matching key in `alfred.toml` |
| *Production readiness* | Runs Solstice audit |
| *Talk less* | Receipt mode: ≤4 line status updates |
| *Caveman mode* | Switches to ultra-compressed token-saving voice |

### 21.8 Getting the best results

- **Be declarative.** Say *"10 users, cost effective"* rather than answering a checklist. Alfred infers and records.
- **Do not paste playbook files.** Alfred loads the right shard automatically based on phase.
- **Say exactly what you mean.** *Continue* executes; *what's next* reports status. They are not interchangeable.
- **Approve honestly.** Only say **I approve** after you have tested the demo or reviewed the feature.
- **Declare changes in plain English.** *We need GDPR now*, *switch to Hono*, *add RBAC* — Alfred updates the durable source of truth before code.
- **Use one chat per major phase if context degrades.** Fox will tell you when a fresh chat is recommended.

### 21.9 What Alfred does not do

- Execute deploy commands in your cloud account (he writes the pipeline; you push the tag).
- Replace legal counsel or sign contracts.
- Run real user acceptance testing with external stakeholders (he provides a checklist; you coordinate the humans).
- Add new characters to the Gotham cast. The family is fixed: Alfred, Fox, Robins, Barbara, Oracle, Solstice, Stephanie, Vicki, Harper.
- Claim 9+ quality without running the adversarial benchmark suite.
- Act as RFP / pre-sales / staff-augmentation, fixed-bid vs T&M commercial control, or SAFe / multi-vendor PMO.
- Run design-only brand engagements with no implementation path.

### 21.10 Profile-aware ceremony

Alfred adapts depth to the project:

- **CLI / library:** skips `design_system`, UI, E2E, staging UAT — or set `e2e_required = false` in `alfred.toml` on any profile.
- **API-only:** skips design_system; may skip E2E.
- **Internal web tool:** design_system optional; UAT optional.
- **SaaS / public web:** design_system required; auth + RBAC baseline proposed; UAT recommended.
- **Oracle track:** adds GDPR/HIPAA/SOC2 compliance gates and data retention rules.
- **Enterprise tier:** adds per-milestone blast-radius reviews and cross-team conflict zones.

If a project outgrows `lite`, Alfred offers an upgrade to `standard` once — never silently.

---

## Further reading

| Topic | File |
|-------|------|
| Day-to-day how-to | `HOW-TO-USE.md` |
| First hour | `DAY-1.md` |
| Install | `INSTALL.md` |
| Bat-Loop detail | `loop-engineering.md` |
| Graph layer | `graph-engineering.md` |
| Fox commands | `fox.md` |
| Project config (`alfred.toml`) | this file §17b · `templates/alfred.toml.stub` |
| Autonomy rules | `autonomy.md` |
| Overnight | `loop-patrol.md` |
| Engagement modes (Axis C) | `engagement-modes.md` |
| Demo feedback / intent debt | `engineering-gates.md` |
| Feature commit convention | `commit-convention.md` |
| Bat-Loop quality levers | maker `gothamFiles/specs/QUALITY-LEVERS.md` (maker) |
| Greenfield playbook index | `playbook-index.md` / `playbook-new.md` |
| Brownfield | `playbook-retrofit.md` |
| Feature loop shard | `playbook-feature-loop.md` |
| Team | `team.md` |
| Natural language map | `intents.md` |
| Bruce invocation recipes | this file §18 |
| Domain grill | `playbook-discovery.md` (sub-step 0) + `grill-with-docs` skill |
| Vicki research | `playbook-vicki-vale.md` |
| Harper PRFAQ | `playbook-harper-row.md` |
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
