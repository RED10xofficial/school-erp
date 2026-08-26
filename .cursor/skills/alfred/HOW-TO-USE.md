# Alfred — How to Use

**Alfred** is a Cursor Agent skill that runs a full software engineering process: discovery, requirements, architecture, contract-first APIs, tests-first implementation, review gates, and production readiness.

You talk to Alfred in **Agent mode** using **natural language**. Describe what you need — stack, scale, features, bugs, audits. Alfred routes phases, captures your decisions, and runs the right steps. You do **not** paste playbook files or memorize shortcut commands.

**Default mode is soft:** Cursor hooks nudge the agent; Gatekeeper runs when you (or Alfred) invoke it. Enable git hooks or CI `--strict` later if you want hard blocking.

---

## Table of contents

1. [What Alfred is](#what-alfred-is)
2. [Enforcement tiers](#enforcement-tiers)
3. [How Alfred listens (three behaviors)](#how-alfred-listens-three-behaviors)
4. [Capabilities](#capabilities)
5. [Fresh project — step by step](#fresh-project--step-by-step)
6. [Existing codebase (retrofit)](#existing-codebase-retrofit)
7. [The full pipeline](#the-full-pipeline)
8. [Feature loop (per feature)](#feature-loop-per-feature)
9. [How to talk to Alfred](#how-to-talk-to-alfred)
10. [Terminal commands](#terminal-commands)
11. [Tools: Bat-computer, Gatekeeper, hooks](#tools-bat-computer-gatekeeper-hooks)
12. [Tracks: bat-signal, gotham, oracle](#tracks-bat-signal-gotham-oracle)
13. [Tackling a great project](#tackling-a-great-project)
14. [Where files live](#where-files-live)
15. [Glossary](#glossary)
16. [Recovery and troubleshooting](#recovery-and-troubleshooting)
17. [Further reading](#further-reading)

---

## What Alfred is

| Piece | Role |
|-------|------|
| **Alfred skill** | Butler that routes phases, captures your intent, writes docs, runs build loops |
| **intents.md** | Natural language routing — **FULL** reads source shard; **LEAN** uses compiled `alfred-lean.md` only (never double-load) |
| **concerns-capture.md** | Records stack, structure, and preferences you state — any phase |
| **adaptive-interview.md** | Gap-driven questions only — infers from your brief, no question stack |
| **activation-modes.md** | **LEAN** vs **FULL** — token-optimal skill loading |
| **voice-economy.md** | Formal butler brevity — Batman voice, not Caveman |
| **Ponytail rule** | Always-on lean-code discipline (`.cursor/rules/ponytail.mdc`) |
| **Bat-computer** | `node scripts/alfred-next.mjs` — next step + files to `@` + writes `preflight.json` |
| **Gatekeeper** | `node scripts/alfred-gate.mjs` — verifies yaml matches disk; exit 1 on FAIL |
| **Cursor hooks** | `.cursor/hooks.json` — session context; **hard deny** on source edits during planning (`alfred-pre-source.mjs`) |
| **project-status.yml** | Project memory: phase, features, sub-step flags, tech debt |
| **gothamFiles/** | Alfred-managed docs, OpenAPI, design mockups, ADRs |

Alfred addresses you as **Master Bruce** (you are product owner + lead dev). He will push back on bad plans, scope creep, and skipped gates.

### Bat-Loop — three things you say

| You say | When |
|---------|------|
| **proceed** / **go** | Kickoff debrief · intent lock (sub-step 0) |
| **I approve** | Demo per feature |
| **wait** | Pause the loop |

Everything else Alfred runs. Receipt ≤4 lines. See `loop-engineering.md`.

For overnight work Alfred uses `alfred-patrol.mjs`: a durable process loop with
resume, budgets, telemetry, Fox verification, and hard circuit breakers. You
still say **I approve** by default. If you explicitly establish a risk-autonomy
standing order, Alfred may approve low-risk features only after all configured
hard evidence passes; uncertain, medium/high-risk, auth, billing, PII,
migration, and destructive work still comes to you.

---

## Enforcement tiers

Alfred uses **three layers**. Start at tier 1; add tiers only when you need them.

**Day 1 quick start:** `DAY-1.md` in the skill folder.

| Tier | What | When to use |
|------|------|-------------|
| **1 — Planning lock (default)** | `alfred-pre-source` **denies** product/scaffold edits during discovery/PRD/architecture; Gatekeeper on yaml edits | Day one through cave PASS |
| **2 — Build mandatory (default)** | Gatekeeper on every `project-status.yml` edit in `feature_loop`; sub-step order enforced on source edits | Coding — automatic after install |
| **3 — Strict** | Git pre-commit (`--strict`) and/or CI `--verify --strict` | Agent repeatedly skips gates; team repo |

**Fast paths:** `bat-signal` and `nano` tracks bypass source lock for hotfixes and ≤1-file edits.

**Tier 1 is enough** for most solo Cursor work if you follow the loop. Tier 3 is insurance, not a prerequisite.

```
Bootstrap → Cursor hooks (tier 1)
         → Gatekeeper on demand (tier 2)
         → alfred-hooks.mjs + git config (tier 3, optional)
```

---

## How Alfred listens (three behaviors)

These run on **every message** — not only during "architecture" or "discovery."

### 1. Natural language routing (`intents.md`)

Say what you want in plain English. Alfred decides the phase, sub-step, script, or global skill.

```
What's next?
Write tests for the auth feature.
Are we ready to start coding?
Can you do a production readiness check?
Fix the session timeout bug.
```

No `Alfred backend F2` syntax required (it still works if you use it).

### 2. Concerns capture (`concerns-capture.md`)

When you **declare** choices, Alfred records them **in the same turn** — at any phase:

```
I'm using React, Node, Express, Tailwind in a monorepo.
Modular monolithic backend, feature-sliced React, Zustand for state.
No mobile in v1. GDPR required.
```

Alfred writes `CONSTRAINTS.md`, `project-status.yml`, and related docs — then enforces them in skill procurement and build loops. He does **not** re-ask what you already said.

### 3. Gap-driven interview (`adaptive-interview.md`)

When Alfred needs requirements, he runs a **gap scan** first:

| Your brief contains | Alfred does |
|---------------------|-------------|
| *10 users, cost effective* | Infers small scale, monolith, low budget → writes NFR/CONSTRAINTS |
| *task tracker for our team* | Infers problem + audience |
| Full stack + idea in one message | May ask **zero** questions and draft docs |

He does **not** run a fixed list of seven questions. He asks **one question per turn** only for **UNKNOWN** gaps. `question_count` can be **0**.

**Bad:** You said *10 users, cost effective* → Alfred asks *"How many users?"* and *"What's your budget?"*

**Good:** Alfred infers, persists, then asks at most one thing still missing — or proceeds straight to `FEATURE_LIST.md`.

---

## Capabilities

### Discovery and planning

- Gap-driven interview (0–10 questions **only for unknowns**)
- Feature list with F-ids, milestones, risk levels
- Constraints, NFR, out-of-scope
- Optional domain grill (`grill-with-docs` skill)

### Requirements and design

- PRD per feature: user stories, binary ACs, security checklist
- Architecture docs: `ARCHITECTURE.md`, `DATABASE.md` (data design policy, indexes, denorm register — `engineering-gates.md` §8.4), `CICD.md`, `OBSERVABILITY.md`, `DX_SETUP.md`
- ADRs, design system, stack-native screen mapping per feature
- Design craft shards: tone, image-import, motion, audit — **sample prompts** in `COOKBOOK.md` Part 2 §11–13
- Skill procurement: curates stack-specific Agent skills (including **data** / DB performance when database layer set) into a manifest

### Build loops (per feature)

- OpenAPI **before** implementation
- Tests that **fail first** → backend (migration §9 + query review §9.1) → observability → frontend
- Code review gate; human demo approval (**"I approve"**)
- Tech debt logging

### Ship and operate

- ROADMAP, README, CHANGELOG, runbook, dependency audit
- Production readiness audit (proactive suggestion after **done** phase)
- Post-ship planning

### Enforcement (when you need it)

- **Cursor hooks** — agent reminders on session start and after `project-status.yml` edits
- **Gatekeeper** — yaml ↔ disk sync; sub-step order; cave inspection; demo approval files
- **Git / CI** — optional commit and pipeline blocking (`--strict`)

### Parallel work

- **Robins** — separate Agent chats for independent tasks; Alfred proposes, you approve

---

## Fresh project — step by step

### Prerequisites

- [Cursor](https://cursor.com) with **Agent mode**
- Node.js (for Alfred scripts)
- Git (recommended; required only for tier 3 git hooks)

### Step 1 — Add Alfred (pick one)

**Recommended — portable bundle**

1. Copy **`alfred/`** into the project root
2. `cd alfred && node deploy.mjs` — wait a few seconds; `alfred/` should disappear (delete it from the project root if it remains)
3. Reload Cursor, then say **`Alfred ready`**

Upgrade an existing Alfred project the same way. If Cursor or Windows hangs (common after upgrade, or mid-loop with parallel tasks), say `System is hanging — can you do the needful`. Undo: *restore RAM-safe*. Status / *What's next?* is report-only — never edit `scripts/alfred-*`.

**Or copy skill folder + chat**

1. Copy **`.cursor/skills/alfred/`** into your project
2. Open Agent and say: **`Alfred ready`**
3. Reload Cursor once (hooks)

**Or terminal** (from the project root)

```bash
node .cursor/skills/alfred/install.mjs --install --prune-bundle
```

**Template repo shortcut**

```bash
node scripts/alfred-bootstrap.mjs
```

Installs tier 1 (soft mode): Ponytail rule, Alfred scripts, `gothamFiles/`, starter `project-status.yml`, Cursor hooks.

Human one-pager: `INSTALL.md` in the skill folder.

**Optional — tier 3 strict commits** (skip until you need it):

```bash
node scripts/alfred-hooks.mjs install
```

The installer preserves and uses the active Git hooks path; do not set `core.hooksPath` manually afterward.

### Step 2 — Open Agent and describe your project

You can say just `Alfred`, or lead with a rich brief:

```
Alfred, I need a cost-effective task tracker for about 10 users on our team.
We're using React, Node, Express, Tailwind in a monorepo — feature-sliced frontend,
modular monolith backend, Zustand for state.

This is my project — what's your opinion, and how are we going to do it?
```

Alfred will **capture declarations**, **gap-scan**, detect **planning lock** (source deny + Gatekeeper on yaml), and deliver a **kickoff debrief**:

1. What he understood from your brief  
2. Honest opinion (scope, risks, architecture)  
3. The workflow he will follow (discovery → … → production readiness)  
4. What enforcement tier is active  
5. *Shall I proceed?* — he waits before writing `FEATURE_LIST.md` unless you say yes  

If your brief already covers everything, he may ask **zero** questions and propose starting discovery artifacts on approval.

### Step 2b — Solution Forge (client / operational problem — before build)

When your message is a **manual-process pain story** (paper handoffs, legacy devices, gate/weighing/audit gaps) and you want a **polished system proposal** — not code yet:

```
My client uses paper at the gate, then re-keys at the weighbridge — scale has no search.
Solution forge — suggest a better system.
```

Alfred runs multi-persona stress-test (operational actors + Barbara/Tim/Stephanie) and Tower on the draft proposal, then writes **`gothamFiles/docs/PROPOSED-SOLUTION.md`**.

Review that file, then say **proceed** — Alfred seeds `FEATURE_LIST` from §8 and continues kickoff/discovery. Say **re-forge** to run the forge again.

**Not this:** *X vs Y* tech compare → explore · *forge the idea* → Harper PRFAQ · *stress-test the feature list* → Tower at discovery lock.

See [playbook-solution-forge.md](./playbook-solution-forge.md) · COOKBOOK §6b.

### Step 3 — Answer only if there is a gap

If your first message already covers users, budget, stack, and idea, Alfred may ask **nothing** and draft `FEATURE_LIST.md`, `NFR.md`, `CONSTRAINTS.md` directly.

If one critical gap remains, you get **one** question — not a questionnaire.

### Step 4 — Phases in order

| Phase | You do | Alfred produces |
|-------|--------|-----------------|
| **discovery** | Review or fill gaps | `FEATURE_LIST`, `NFR`, `CONSTRAINTS`, `OUT_OF_SCOPE` |
| **prd** | Review PRDs | `gothamFiles/docs/features/F1-*.md` |
| **architecture** | Approve skill manifest (Alfred runs `npx skills find` per layer — React, backend, ORM, ui-ux-pro-max, impeccable, WCAG) | Arch docs, ADRs, `SKILL-MANIFEST.yml`, `INFRA-MANIFEST.yml`, `SCALING-FORECAST.md` (when hosted), project skill |
| **cave inspection** | Fix FAIL items | Gatekeeper PASS |
| **design_system** | Answer design interview (colours, theme, type); fix WCAG failures Alfred flags | `DESIGN-TOKENS.md`, `DESIGN_SYSTEM.md`, `PRODUCT.md` — Impeccable mandatory (`impeccable_required`, default on) |
| **feature_loop** | Demo each feature | Code + tests per feature |
| **done** | Review ship checklist | README, CHANGELOG, RUNBOOK |
| **production_readiness** | Review audit | `PRODUCTION-READINESS.md` |
| **platform_ops** | Deploy & cost (when `devops_required`) | `COST-MODEL.md`, `SCALING-FORECAST.md`, `PLATFORM-OPS.md` |

After every sub-step (tier 2 — make this habit even in soft mode):

```bash
node scripts/alfred-next.mjs
node scripts/alfred-gate.mjs
```

Fix any FAIL before continuing. In `feature_loop`, add `--verify` after backend/frontend sub-steps.

### Step 5 — Approve demos

1. Test the feature against acceptance criteria
2. Say **"I approve"** (or list issues)
3. Alfred writes `gothamFiles/.approvals/F1.demo` then sets `demo_approved: true`

Gatekeeper rejects `demo_approved: true` without the approval file.

### Step 6 — Production readiness

When all features ship, Alfred **proactively asks**:

> *Before Gotham relies on this code, Master Bruce, I strongly recommend a production readiness audit. Shall I run one now?"*

Reply naturally:

```
Yes — can you do a production readiness check?
```

---

## Existing codebase (retrofit)

```
Alfred
```

Bat-computer detects **RETROFIT** when existing code is present (`src/`, Next.js `app/`, `backend/`, `frontend/`, `web/`, `mobile/`). Alfred surveys that codebase, backfills docs, gap-scans for planned work, and creates `project-status.yml` reflecting **reality** — not a blank-slate kickoff.

Playbook: `.cursor/skills/alfred/playbook-retrofit.md`

---

## The full pipeline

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

**Golden rules:**

- One feature at a time in `feature_loop`
- Keep one Agent chat while Fox reports PEAK/GOOD; rotate only when Fox signals context pressure
- Attach only Bat-computer pre-flight files (max 5) — see `gothamFiles/.gate/preflight.json`
- Cave inspection before feature code
- **LEAN** activation in build loops; **FULL** for discovery/architecture

---

## Feature loop (per feature)

| Sub-step | Name | Output |
|----------|------|--------|
| **0** | Design prep | PRD `screens:` mapping (stack-native, no HTML) |
| **0.5** | Spike | Spike doc (if `risk: high`) |
| **1** | OpenAPI | `gothamFiles/openapi/fN.yaml` |
| **2** | Tests | Failing tests per AC |
| **3** | Backend | Code until tests green |
| **3.5** | Observability | Logs, error capture |
| **4** | Frontend | UI per design + OpenAPI + CONSTRAINTS |
| **4.5** | Code review | Security, contract drift, lint |
| **5** | Demo | You **approve** → approval file |

Natural language examples:

```
Continue with the auth feature.
Write the API contract for login.
Implement the backend for F2.
Build the UI for the dashboard.
Review F2 before I demo it.
```

Alfred resolves the feature id and picks the **lowest incomplete sub-step** if you say *"continue with F2."*

---

## How to talk to Alfred

### Session and planning

| You might say | Alfred does |
|---------------|-------------|
| *Alfred* / *What's next?* / *Continue* | Bat-computer + current phase |
| *Where were we?* | Recap from `project-status.yml` |
| *This is my project — what's your opinion and how will we do it?* | **Kickoff debrief** — analysis, honest opinion, full workflow, soft/manual/strict mode, then *Shall I proceed?* |
| *Let's plan a new app* | Discovery — gap scan first |
| *Write PRDs for all features* | PRD phase |
| *Design the architecture* | Architecture — skips topics you already declared |
| *Find skills for our stack* | Skill procurement |
| *Stress-test this* / *poke holes in the plan* | Alfred may offer **Tower review** (Barbara) before locking stack or architecture — say *yes* or *skip* |

### Scale, budget, and constraints (any phase)

| You might say | Alfred does |
|---------------|-------------|
| *10 users, cost effective* | Infers monolith + small scale — **does not** ask user count or budget |
| *Solo dev, internal tool* | Infers team size, not public-facing |
| *React, Express, monorepo, Zustand…* | `CONSTRAINTS.md` + yaml; enforces in build loops |
| *No mobile v1* / *GDPR* | `OUT_OF_SCOPE.md` / `NFR.md` / oracle track |

### Build, gates, ship

| You might say | Alfred does |
|---------------|-------------|
| *Are we ready to start coding?* | Cave inspection + Gatekeeper |
| *Write tests first for auth* | Tests sub-step |
| *Implement the backend* / *Build the UI* | Backend / frontend loop |
| *I approve* | Demo approval file + yaml |
| *Fix this bug* | bat-signal track |
| *Wrap up the project* | Done phase |
| *Production readiness check?* | Solstice (DevOps engineer) — `production-readiness` skill |
| *Platform ops* / *hosting setup* | `playbook-platform-ops.md` — skip for game-native / cli / no deploy |
| *Scaling forecast* / *when Kafka* / *future infra* | refresh `SCALING-FORECAST.md` — skip when no deploy |
| *Drop F3* / *change direction* | Recovery |
| *Can we parallelize?* | Robin briefings |

Agent reference: `intents.md` · Declarations: `concerns-capture.md` · Interviews: `adaptive-interview.md`

---

## Terminal commands

| Command | When |
|---------|------|
| `node scripts/alfred-next.mjs` | After every sub-step — next action + pre-flight `@` list |
| `node scripts/alfred-gate.mjs` | Verify yaml ↔ disk (tier 2 habit) |
| `node scripts/alfred-gate.mjs --cave --write-cave` | Before `feature_loop` |
| `node scripts/alfred-gate.mjs --verify` | Also run `npm run lint`, `typecheck`, `test` + OpenAPI path check |
| `node scripts/alfred-gate.mjs --strict` | Exit 1 on CONCERNS or FAIL |
| `node scripts/alfred-gate.mjs --verify --strict` | CI / tier 3 |
| `node scripts/alfred-bootstrap.mjs` | Install Alfred into a repo |
| `node scripts/alfred-fox.mjs --ram-safe` | Pin RAM-safe scheduler in all config layers (quality gates stay on); clears orient |
| `node scripts/alfred-fox.mjs --ram-safe-restore` | Restore scheduler keys from last RAM-safe backup |
| `node scripts/alfred-hooks.mjs install` | Tier 3 — pre-commit Gatekeeper |

---

## Tools: Bat-computer, Gatekeeper, Context7 MCP, hooks

### Cursor hooks (tier 1 — default)

File: `.cursor/hooks.json`

| Hook | Trigger | Effect |
|------|---------|--------|
| `sessionStart` | New Agent session | Injects Alfred context + live Bat-computer output |
| `postToolUse` | `Write` / `StrReplace` / `EditNotebook` on `project-status.yml` | Reminds agent to run Bat-computer + Gatekeeper |

Scripts: `.cursor/hooks/alfred-session.mjs`, `.cursor/hooks/alfred-after-status.mjs`

**Advisory only** — does not block commits or tool calls. Reload Cursor after bootstrap if hooks do not fire.

### Bat-computer

```bash
node scripts/alfred-next.mjs
```

Shows mode, phase, feature, next sub-step, gate status, and up to 5 files to `@`. Writes `gothamFiles/.gate/preflight.json` for **LEAN** activation. Shows **⛔ BLOCKED** when Gatekeeper FAILs during build phases.

Read `@gothamFiles/.gate/preflight.json` instead of re-running when Alfred just ran Bat-computer in the same turn.

### Context7 MCP (library docs — when enabled in Cursor)

Alfred **must** use Context7 before installing or configuring stack libraries (F1 foundation, backend/frontend loops). Full rules: `context7.md`.

| Tool | Purpose |
|------|---------|
| `resolve-library-id` | Find current docs ID for e.g. Tailwind CSS, Hono, Drizzle |
| `query-docs` | Fetch install steps, config shape, API patterns |

**Default:** latest stable packages. **Tailwind v4:** CSS `@import "tailwindcss"` + `@theme` — not `tailwind.config.js` unless docs say otherwise.

If Context7 is not enabled, Alfred logs version risk in `notes[]` and uses official doc URLs.

### Environment manifest (MCP, plugins, rules)

After skill manifest approved, Alfred runs `environment-procurement.md` — presents MCP/plugin/rule checklist, auto-installs Alfred-owned items after Bruce *proceed*, records `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml`. Fox: `node scripts/alfred-fox.mjs --environment-scan --json` (syncs `status: detected` on manifest rows when MCP/plugins/agents are live).

**Optional Cursor surfaces** (same Alfred flow as natural language): `install.mjs --install` copies `.cursor/agents/robin-*`, `.cursor/commands/alfred-*`. Slash commands: `/alfred-status`, `/alfred-proceed`, `/alfred-approve`, `/alfred-fix`, `/alfred-overnight`, `/alfred-environment`, `/alfred-ram-safe`. See `cursor-surfaces.md`.

### Gatekeeper (tier 2+)

Mechanical checks — yaml flags must match files on disk; sub-step order cannot be skipped; demo needs approval file; cave inspection before `feature_loop`.

```bash
node scripts/alfred-gate.mjs          # PASS/CONCERNS/FAIL — planning phases log; feature_loop blocks on FAIL
node scripts/alfred-gate.mjs --strict # exit 1 on CONCERNS or FAIL
```

**What Gatekeeper enforces:**

| Check | Example |
|-------|---------|
| Sub-step order | Cannot set `backend: true` before `openapi` + `tests` |
| Artifact sync | `openapi: true` requires `gothamFiles/openapi/fN.yaml` on disk |
| Cave inspection | PRDs, NFR, SECURITY.md, manifest approved before `feature_loop` |
| Demo approval | `demo_approved: true` requires `gothamFiles/.approvals/FN.demo` |
| Traceability | Every PRD AC has a row in `TRACEABILITY.md` before demo |
| Verify mode | `npm run lint/typecheck/test` + OpenAPI paths exist in source |

### Git hooks (tier 3 — optional)

When tier 1 reminders are not enough and you want **commit blocking**:

```bash
node scripts/alfred-hooks.mjs install
```

The installer preserves and uses the active Git hooks path. Pre-commit runs `alfred-gate.mjs --strict`. Enable only after you catch yourself or the agent skipping gates.

### CI (tier 3 — optional)

```yaml
- name: Alfred Gatekeeper
  run: node scripts/alfred-gate.mjs --verify --strict
```

---

## Tracks: bat-signal, gotham, oracle

| Track | Use when | Pipeline |
|-------|----------|----------|
| **gotham** | Default new product | Full discovery → ship |
| **bat-signal** | Bug or tiny change (1–3 ACs) | Tests → fix → lint → approve |
| **oracle** | GDPR / HIPAA / SOC2 in NFR | Gotham + compliance gaps |

```
Fix the login redirect — users land on a blank page after OAuth.
```

---

## Tackling a great project

### 1. Lead with a rich brief

Put users, budget, stack, and idea in your **first message**. Alfred infers and asks less.

### 2. Scope v1 ruthlessly

≤8 features for first milestone. Rest → `OUT_OF_SCOPE.md` or `PROPOSED.md`.

### 3. Declare stack early

Tell Alfred your monorepo layout, state library, and patterns once — he enforces them in every loop.

### 4. NFR with real numbers

Latency, uptime, WCAG, auth — Gatekeeper checks NFR at cave inspection.

### 5. Contract-first + tests-first

OpenAPI before code. Failing tests before implementation.

### 6. One feature, one branch, bounded chat context

Branch `feature/fN-name`. Chain sub-steps in the same chat while context is PEAK/GOOD; rotate on Fox's DEGRADING/ROTATE/POOR signal. Max 5 `@` files from `preflight.json`.

### 7. Robins for parallelism

Alfred proposes; you approve; paste briefings into new chats.

### 8. Cave inspection before code

```bash
node scripts/alfred-gate.mjs --cave --write-cave
```

### 9. Production readiness before real users

Alfred suggests after **done**; you can also ask anytime.

### 10. Daily rhythm

| When | Action |
|------|--------|
| Start session | Cursor hook injects Bat-computer — or ask *Alfred, what's next?* |
| Before coding | `node scripts/alfred-next.mjs` |
| After yaml update | `node scripts/alfred-gate.mjs` (hook nudges you if you forget) |
| End of feature | Demo → **"I approve"** |
| Gates keep getting skipped | Enable tier 3 git hooks |

---

## Where files live

### Alfred skill pack

```
.cursor/skills/alfred/
  HOW-TO-USE.md         ← this guide
  activation-modes.md   ← LEAN vs FULL
  voice-economy.md      ← formal brevity (not Caveman)
  standing-orders.md    ← warnings on demand
  intents.md            ← natural-language routing
  concerns-capture.md   ← your declarations (any phase)
  adaptive-interview.md ← gap-driven interview
  project-kickoff.md    ← brief + opinion/plan → workflow debrief
  context7.md         ← Context7 MCP — latest library docs before install/config
  environment-procurement.md ← MCP, plugins, rules, hooks checklist → ENVIRONMENT-MANIFEST.yml
  engineering-gates.md  ← SECURITY, TEST_STRATEGY, cave rules
  SKILL.md              ← invoke: Alfred
  character.md          ← voice, scan steps, standing orders
  playbook-new.md       ← phases + feature loop
  playbook-retrofit.md  ← brownfield
  reference.md          ← ROADMAP, milestones, CI, recovery
  robins.md             ← parallel work
  templates/
```

### Cursor hooks (tier 1)

```
.cursor/hooks.json
.cursor/hooks/
  alfred-session.mjs       ← sessionStart
  alfred-after-status.mjs  ← postToolUse on project-status.yml
```

### Repo root

```
project-status.yml
ROADMAP.md
README.md
CHANGELOG.md
scripts/alfred-*.mjs
.cursor/rules/ponytail.mdc
```

### Project artifacts

```
gothamFiles/
  .approvals/       ← FN.demo (your explicit approvals)
  .gate/            ← preflight.json, cave-last.json
  docs/             ← FEATURE_LIST, NFR, ARCHITECTURE, features/, adr/
  openapi/          ← f1.yaml, f2.yaml, …
  design/           ← FN/ screen mockups
```

---

## Glossary

| Term | Meaning |
|------|---------|
| **Kickoff debrief** | Alfred's analysis + opinion + workflow plan when you describe the project and ask how you'll work |
| **Gap scan** | Alfred checks what's KNOWN / INFERRED / UNKNOWN before asking |
| **Concerns capture** | Recording stack, scale, structure from your messages |
| **Planning lock** | Tier 1 — pre-source deny on product code during planning + Gatekeeper on yaml |
| **Strict mode** | Tier 3 — git/CI blocks on CONCERNS or FAIL |
| **Cave inspection** | Readiness gate before feature_loop |
| **Gatekeeper** | Script enforcing yaml ↔ disk |
| **Bat-computer** | Script printing next step + pre-flight files |
| **preflight.json** | LEAN activation contract — max 5 `@` files + skills |
| **feature_loop** | One feature's build cycle (sub-steps 0–5) |
| **demo_approved** | You tested and said **"I approve"** |
| **Robin** | Parallel Agent chat with a focused brief |
| **gotham / bat-signal / oracle** | Project tracks (full / quick fix / compliance) |

---

## Recovery and troubleshooting

| Problem | Fix |
|---------|-----|
| Lost chat context | *Alfred, where were we?* or `node scripts/alfred-next.mjs` |
| Alfred asks what you already said | Remind him — gap scan should skip; see `adaptive-interview.md` |
| Gatekeeper FAIL | Read issues; fix artifacts or revert dishonest yaml flags |
| Scope changed | *We need to drop F3* / *change direction* |
| Cannot commit | Fix Gatekeeper issues (only if tier 3 hooks installed) |
| Cursor hooks not firing | Reload Cursor; check Settings → Hooks; verify `.cursor/hooks.json` exists |
| Ponytail missing | `node scripts/alfred-bootstrap.mjs` |
| Machine hanging / RAM during Alfred work | `System is hanging — can you do the needful` |
| `alfred/` still there after deploy | Delete it from the project root. Delete leftover `scripts/alfred-build-bundle.mjs` if present (maker-only) |
| Status / *What's next?* starts editing Fox scripts | Stop — status is report-only. Redeploy; do not patch `scripts/alfred-*` |
| Agent skips gates repeatedly | Run Gatekeeper manually after every sub-step; then enable tier 3 hooks |

---

## Further reading

| Topic | File |
|-------|------|
| **Full cookbook** (cast, greenfield, brownfield, Bat-Loop, Fox) | `COOKBOOK.md` |
| **Scenario cookbook + execute pack** (pasteable start + gates for each situation) | `COOKBOOK.md` Part 2 |
| LEAN vs FULL activation | `activation-modes.md` |
| Natural language routing | `intents.md` |
| Your declarations | `concerns-capture.md` |
| Interview rules | `adaptive-interview.md` |
| Brief + opinion / workflow plan | `project-kickoff.md` |
| Security, traceability, cave rules | `engineering-gates.md` |
| Agent behavior | `character.md` |
| Phase prompts | `playbook-new.md` |
| Brownfield | `playbook-retrofit.md` |
| ROADMAP, CI, recovery | `reference.md` |
| Parallel work | `robins.md` |
| Lean code | `.cursor/rules/ponytail.mdc` |

---

**Start now:**

```bash
node scripts/alfred-bootstrap.mjs
```

Then in Agent:

```
Alfred, I want to build [idea] for [users] — [stack and constraints if you know them].
```
