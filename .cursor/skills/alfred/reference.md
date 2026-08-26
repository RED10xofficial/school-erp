---
load_scope: never-lean
tag_load: on-demand
ai_use: Tag-only — Bruce says *reference* / yaml schema / ROADMAP format / recovery, or steering `reference: yes`. Alfred loads preflight.tagged_loads. Human layout guide — not loop context.
---

# Alfred — Reference

> **load_scope: never-lean · tag_load: on-demand** — not in LEAN/FULL unless Bruce tags reference or `steering.md` has `reference: yes`. For normal work use orientation + playbook shards.

*"Everything you need is in here, Master Bruce. I've kept it organised."*

---

## File Layout — What Lives Where

```
ROOT (repository root)
  ROADMAP.md           ← always at root — feature progress, milestones, backlog
  README.md            ← always at root — setup, run, deploy for humans
  CHANGELOG.md         ← always at root — version history, Keep a Changelog format
  project-status.yml   ← phase + features; interview log only while interview active

gothamFiles/           ← all Alfred-managed project documents
  .approvals/          ← FN.demo files (Bruce approval only)
  .gate/               ← Gatekeeper audit (cave-last.json, preflight.json)
  docs/
    FEATURE_LIST.md
    CONSTRAINTS.md
    NFR.md
    OUT_OF_SCOPE.md
    FEASIBILITY.md      ← vague brief only (engineering-gates.md §1)
    RESEARCH.md         ← optional — Vicki Vale landscape research
    SUPPLIED-REQUIREMENTS.md ← Bruce PRD / feature spec paste (Option F)
    PRODUCT-BRIEF.md    ← optional — Harper Row one-pager
    PRFAQ.md            ← optional — Harper Row Working Backwards
    TRACEABILITY.md     ← AC → test → OpenAPI (§5)
    ARCHITECTURE.md
    SECURITY.md
    TEST_STRATEGY.md
    DATABASE.md
    CICD.md
    DESIGN.md             ← tone brief: platform, foundation, layout family, references, anti-slop, pre-flight (before tokens)
    DESIGN-AUDIT.md       ← retrofit visual inventory (optional)
    MOTION-PLAN.md        ← greenfield high-traffic motion tiers (optional)
    MOTION-DEBT.md        ← brownfield animation backlog (optional)
    DESIGN-TOKENS.md
    DESIGN_SYSTEM.md
    OBSERVABILITY.md
    DX_SETUP.md
    DEPENDENCY_AUDIT.md
    RUNBOOK.md
    TECH_DEBT.md        ← overflow for tech_debt[] entries if they need detail
    OPEN_QUESTIONS.md
    PROPOSED.md         ← backlog ideas not committed to v1 (ROADMAP 💡)
    PROPOSED-SOLUTION.md ← Solution Forge system proposal (pre-build; seeds FEATURE_LIST §8)
    COMPLIANCE-GAP.md   ← Oracle mission output (only if compliance flag Y)
    SKILL-MANIFEST.yml  ← curated stack skills (architecture procurement)
    PRODUCTION-READINESS.md ← Solstice patrol (after done phase)
    COST-MODEL.md       ← monthly infra estimates (when devops_required)
    SCALING-FORECAST.md ← forward phase roadmap: when to scale/switch stack; cost deltas (when devops_required)
    PLATFORM-OPS.md     ← deploy, backup, thresholds (when devops_required)
    PERF-M[N].md        ← Tim Drake performance gate output (per milestone)
    INFRA-MANIFEST.yml  ← capacity sizing: replicas, Redis, workers (architecture)
    features/
      FN-[name].md      ← PRD per feature
      FN-architecture.md ← optional — hot feature write/read path detail
    adr/
      ADR-NNN-[name].md ← one per significant decision
    spikes/
      FN-spike.md       ← one per risk: high feature
  openapi/
    fN.yaml             ← one per feature
  design/
    FN/                   ← optional: Figma exports or Bruce-requested static refs only (no HTML mockups)

---

## ROADMAP.md — Format

### Standard format

```markdown
# Roadmap

> Last updated: [YYYY-MM-DD] · [Project name]

## ✅ Completed

- [x] **F1 — [Feature name]** `M1` — [one-line description of what shipped]
- [x] **F2 — [Feature name]** `M1` — [one-line description]

## 🚧 In Progress

- [ ] **F3 — [Feature name]** `M2` — [what is being built right now]

## 📋 [Milestone M2 — name] — target YYYY-MM-DD — Planned

- [ ] **F4 — [Feature name]** — [brief intent]
- [ ] **F5 — [Feature name]** — [brief intent]

## 📋 [Milestone M3 — name] — target YYYY-MM-DD — Planned

- [ ] **F6 — [Feature name]**

## 💡 Backlog (considering)

Not committed. Sourced from `gothamFiles/docs/PROPOSED.md`.

**Not** `PROPOSED-SOLUTION.md` — that file is a **Solution Forge** system design (workflows, personas, implied F-ids). On *proceed*, Alfred promotes §8 to `FEATURE_LIST.md`; it does not live in the ROADMAP backlog.

- [ ] [Idea] — [why useful, why not committed yet]

## ❌ Out of Scope — v1

Sourced from `gothamFiles/docs/OUT_OF_SCOPE.md`.

- [Item] — [brief reason]
```

### When Alfred updates ROADMAP.md

| Event | What Alfred does |
|-------|-----------------|
| New feature added to FEATURE_LIST | Adds to correct Planned milestone section |
| `current_feature` set | Moves feature from Planned → 🚧 In Progress |
| `demo_approved: true` | Moves from In Progress → ✅ Completed (at **commit gate**, sub-step 5.1 — not at demo alone) |
| `git_committed: true` | Fox stamp required; unlocks next feature |
| Feature dropped | Moves to ❌ Out of Scope |
| New idea (not committed) | Adds to 💡 Backlog + `gothamFiles/docs/PROPOSED.md` |
| All features in milestone done | Sets milestone `status: complete` in `project-status.yml` |

### Rules Alfred follows

- `project-status.yml` is the data. `ROADMAP.md` is the display. They must never contradict.
- Every ROADMAP item has an F-id from FEATURE_LIST.md or lives in PROPOSED.md.
- One line per feature. No implementation detail.
- "Last updated" is always refreshed when the file changes.

### Prompt to sync ROADMAP

```
Alfred, read @project-status.yml @gothamFiles/docs/FEATURE_LIST.md
Also read @gothamFiles/docs/OUT_OF_SCOPE.md and @gothamFiles/docs/PROPOSED.md if they exist.

Regenerate ROADMAP.md (root) from current status:
- demo_approved: true → ✅ Completed
- current_feature → 🚧 In Progress
- pending features → 📋 Planned grouped by milestone
- PROPOSED.md items → 💡 Backlog
- OUT_OF_SCOPE.md items → ❌ Out of Scope

Set "Last updated" to today's date.
```

---

## Milestones — Alfred's Guide

*"A milestone is a destination with a calendar, Master Bruce — feature-boxed first, dated so we notice when Gotham drifts."*

Milestones group features into meaningful releases. They are **feature-boxed** (not sprint-boxed) **and dated**. Alfred does not invent agile ceremonies; he does warn on overdue target dates.

### Foundation schedule (mandatory greenfield)

Before kickoff, Bruce answers the schedule question (`adaptive-interview.md`):

| Bruce says | Persist |
|------------|---------|
| ISO / clear go-live date | `schedule.production_target`, `source: bruce`, `resolved: true` |
| *none* / *no deadline* / *whenever* | `production_target: null`, `source: none`, `resolved: true` |

At FEATURE_LIST time Alfred always creates milestones with `target_date`:

1. **Bruce dated** — last milestone (and `schedule.production_target`) = Bruce's date; earlier milestones evenly spaced from today → production
2. **Bruce said none** — Alfred proposes dates (~1 week per feature in the milestone, minimum 2 weeks per milestone) and sets `schedule.production_target` to the final milestone date with `date_source: alfred` on each milestone
3. Present dates with the feature list for confirmation before discovery approval

### When to use milestones

- Greenfield projects after FEATURE_LIST (always — even 1–3 features get at least M1 dated)
- When you want to ship incrementally (v0.1 usable, v0.2 adds depth)
- When features depend on earlier features being done first

### Overdue warnings (Fox)

Fox orient surfaces `schedule_warnings[]` when `target_date` is past and milestone `status` is not `complete`. Alfred mentions overdue / at-risk dates on *status?* / activation Receipt — soft warn, not a hard gate (Bruce may re-date).

- **overdue** — `target_date` < today and not complete
- **at_risk** — within 7 days and not complete

### Milestone schema in project-status.yml

```yaml
schedule:
  production_target: "2026-12-01"   # ISO or null
  source: bruce | none | alfred     # alfred = derived after none + FEATURE_LIST
  resolved: true
  notes: ""

milestones:
  - id: M1
    name: "v0.1 — Foundation"
    goal: "The application is usable end-to-end for the core workflow"
    features: [F1, F2, F3]
    status: pending            # pending | in_progress | complete
    target_date: "2026-09-01"  # ISO date
    date_source: bruce | alfred
  - id: M2
    name: "v0.2 — Collaboration"
    goal: "Multiple users can work together effectively"
    features: [F4, F5]
    status: pending
    target_date: "2026-10-15"
    date_source: bruce | alfred
  - id: M3
    name: "v0.3 — Discovery"
    goal: "Users can find and manage their work at scale"
    features: [F6, F7]
    status: pending
    target_date: "2026-12-01"
    date_source: bruce | alfred
```

### Milestone status rules

- `in_progress` — at least one feature in the milestone has `backend: true`
- `complete` — ALL features in the milestone have `demo_approved: true`
- Alfred updates milestone status automatically on each demo approval
- Re-dating: Bruce may change `target_date` / `production_target` anytime; Alfred syncs ROADMAP and clears stale warnings on next Fox orient

### Prompt to define milestones

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md @project-status.yml

Help me group features into milestones:
1. Which features must ship together to make the app useful at all? → M1
2. Which features form the next meaningful step? → M2
3. Continue until all features are grouped.

For each milestone, write one goal sentence:
"After M[N], a user can [do something meaningful]."

Assign target_date:
- If schedule.source is bruce: back-plan from schedule.production_target
- If schedule.source is none: propose Alfred dates and set production_target to the last milestone

Alfred, flag any milestone that has more than 5 features — that may be too large.
Alfred, warn if Bruce's production date allows fewer than ~3 days per feature.

Output: schedule + milestones array for project-status.yml + milestone sections for ROADMAP.md (include dates).
Ask me to confirm before writing to files.
```

---

## Bat-computer & Wayne bootstrap

```bash
node scripts/alfred-next.mjs      # next step + pre-flight @ list + Gate summary
node .cursor/skills/alfred/install.mjs --install  # install (or say "Alfred ready")
node scripts/alfred-bootstrap.mjs # same as install.mjs (wrapper)
node scripts/alfred-gate.mjs      # Gatekeeper — hard enforcement (exit 1 on FAIL)
node scripts/alfred-hooks.mjs install  # pre-commit hook → .githooks/pre-commit
```

Alfred runs Bat-computer after every status report and sub-step completion.
Alfred runs Gatekeeper before any build loop sub-step and after every yaml update in `feature_loop`.

### Gatekeeper (10/10 enforcement)

| Flag | Effect |
|------|--------|
| `--cave` | Cave inspection (PRDs, NFR, SECURITY, TEST_STRATEGY, manifest, arch_review) |
| `--write-cave` | With `--cave`: writes `architecture.cave_inspection` + `gothamFiles/.gate/cave-last.json` |
| `--verify` | npm lint/typecheck/test + OpenAPI paths found in source (feature_loop) |
| `--strict` | Exit 1 on CONCERNS or FAIL (pre-commit + CI) |
| `--json` | Machine-readable output |

**What Gatekeeper enforces mechanically:**
- `project-status.yml` flags match artifacts on disk (OpenAPI, design, spike, approvals)
- Sub-step order cannot be skipped in yaml (`openapi` before `backend`, etc.)
- `feature_loop` blocked unless `cave_inspection: pass` and skill manifest approved
- `demo_approved: true` requires `gothamFiles/.approvals/FN.demo` with "approved"
- Ponytail harness present

**CI (add to pipeline after tests):**
```yaml
- run: node scripts/alfred-gate.mjs --verify --strict
```

**Pre-commit (once per clone):**
```bash
node scripts/alfred-hooks.mjs install
```

The installer preserves and uses the active Git hooks path; do not set `core.hooksPath` manually afterward.

---

## Ponytail harness (repo-bundled)

| Item | Location |
|------|----------|
| Rule file | `.cursor/rules/ponytail.mdc` · `.cursor/rules/tailwind-design.mdc` |
| Source | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) |

Always-on via Cursor rules — not searched on skills.sh. Alfred checks before build loops.

**Ponytail × Alfred treaty:** ponytail ladder applies on implementation loops **except** auth, validation, error logs, tests Alfred requires, WCAG from NFR, observability sub-step 3.5.

---

## Skill Management

*"The right tool for the right job, Master Bruce — but not every tool in the belt at once."*

### Procurement skill (mandatory at architecture)

Before feature loops, Alfred **reads and follows** `find-skills`:

| Location | Skill |
|----------|-------|
| `~/.agents/skills/find-skills/SKILL.md` | User-level (preferred) |
| `vercel-labs/skills@find-skills` | Install via `npx skills add` if missing |

`find-skills` is the **supplier catalog**. Alfred is the **curator** — search, verify, dedupe, manifest, distil. Do **not** re-run find-skills every sub-step.

### Commands

```bash
npx skills find [query]
npx skills add [owner/repo@skill] -y          # project → .agents/skills/
npx skills add [owner/repo@skill] -g -y       # global → ~/.agents/skills/
npx skills check && npx skills update
```

Browse: https://skills.sh/

### All skill locations Alfred checks

| Location | Scope |
|----------|-------|
| `.cursor/skills/` | Project — Cursor UI (e.g. `alfred`, `production-readiness` bundled on install) |
| `~/.cursor/skills/` | User — Cursor UI (optional overrides) |
| `~/.agents/skills/` | User — `npx skills add -g` (e.g. `find-skills`, `grill-with-docs`) |
| `.agents/skills/` | Project — `npx skills add` (stack skills + project skill) |

Project-level wins on name clash.

### Skill procurement flow (architecture gate)

```
Stack locked in ARCHITECTURE.md + DATABASE.md
        ↓
Read find-skills SKILL.md
        ↓
For each layer → npx skills find [query] → verify installs + source
        ↓
Curate: ONE primary skill per layer (frontend, backend, database, testing, performance, process)
        ↓
Resolve conflicts → log in conflicts_resolved → ask Bruce if ambiguous
        ↓
Present manifest → Bruce approves
        ↓
npx skills add … -y (project-level)
        ↓
Write gothamFiles/docs/SKILL-MANIFEST.yml + sync project-status.yml skill_manifest
        ↓
Read each installed skill ONCE → distil into .agents/skills/[project]/SKILL.md
        ↓
Set skill_manifest.status: approved · architecture.project_skill: true
```

**Layer → search queries** (substitute stack from `project.stack`):

| Layer | Search when stack includes |
|-------|---------------------------|
| frontend | `react`, `nextjs`, `vue`, `svelte`, `[css framework]` — React stack **requires** a React skill in manifest |
| backend | `hono`, `express`, `fastapi`, `django`, `rails` |
| database | `sqlite`, `postgres`, `drizzle`, `prisma`, `[orm]` |
| data | `[db] performance`, `database design` — auto-proposed when database layer set; sub-step 3 |
| testing | `vitest`, `jest`, `playwright`, `pytest`, `e2e` |
| performance | `web vitals`, `core web vitals`, `lighthouse` |
| process | `tdd`, `test driven`, `testing` (for sub-step 2) |
| design | `ui-ux-pro-max` — default: `nextlevelbuilder/ui-ux-pro-max-skill@ui-ux-pro-max` |
| design_craft | `impeccable` — default: `pbakaus/impeccable@impeccable` |
| motion_craft | **optional** — `review-animations` (greenfield) or `improve-animations` (retrofit); see `design-motion.md` |
| accessibility | `wcag` — default: `wshobson/agents@wcag-audit-patterns` |

**Procurement is not optional.** Alfred must run `npx skills find` for each layer query and read `find-skills` SKILL.md before presenting the manifest. Skipping find-skills and guessing packages is a standing-order violation (`character.md`).

### Conflict resolution (Alfred rules)

1. **Higher installs + trusted source wins** (`vercel-labs`, `anthropics`, `microsoft`)
2. **More specific wins over generic** — only add second skill if primary lacks coverage; document why
3. **ARCHITECTURE.md / CONSTRAINTS.md win over skills** — e.g. Drizzle chosen → do not also load Prisma + raw SQLite skills
4. **Log every drop** in `conflicts_resolved` with reason
5. **One question to Bruce** if still tied — never install both conflicting primaries

### Token rules for skill stack

| When | Load |
|------|------|
| Every feature sub-step | `@.agents/skills/[project]/SKILL.md` (distilled index — always) |
| Same sub-step | Only `path` entries from manifest `sub_step_load["N"]` for that sub-step |
| Architecture procurement | Read find-skills + all candidate skills once, then distil |
| Never | Full manifest + all SKILL.md files every loop |
| Never | Re-run `npx skills find` mid feature loop unless stack changed |

Default `sub_step_load` (override in manifest if needed):

| Sub-step / phase | Layers |
|------------------|--------|
| design_system | design, design_craft, accessibility |
| 0 Design | design, design_craft, frontend |
| 1 OpenAPI | backend |
| 2 Tests | testing, process |
| 3 Backend | backend, database |
| 3.5 Observability | backend |
| 4 Frontend | frontend, design_craft, performance |
| 4.5 Review | project skill, accessibility, design_craft, motion_craft (when procured + depth ≠ none) |

When `impeccable_required = true` (default), Fox also forces `@.cursor/skills/impeccable/SKILL.md` on design_system + 0/4/4.5 even if the manifest `design_craft.path` is empty.

### Trusted sources

| Source | Strength |
|--------|----------|
| `vercel-labs/agent-skills` | React, Next.js, web design, testing |
| `anthropics/skills` | Frontend design, document processing |
| `microsoft/` | TypeScript, Azure, DevOps |
| `ComposioHQ/awesome-claude-skills` | Wide variety |

Prefer 1,000+ installs. Below 100 — Alfred notes and asks Bruce.

### When no skill matches

*"I searched, Master Bruce, and found nothing suitable for [layer]. I will proceed using general knowledge and document the gap in OPEN_QUESTIONS.md."*

### Project skill (distilled index — not a replacement)

```
Alfred, read @project-status.yml @gothamFiles/docs/SKILL-MANIFEST.yml @gothamFiles/docs/ARCHITECTURE.md

Create .agents/skills/[project-name]/SKILL.md:
- Non-negotiable rules distilled from each manifest layer skill
- Links: package id + local path per layer
- Run commands, conventions, ADR summary, tech_debt awareness
- "When in doubt, re-read the layer skill at [path]"

From F1 onward loops use:
@gothamFiles/docs/features/FN.md @gothamFiles/openapi/fN.yaml @[project-skill]
+ manifest paths for this sub-step only
```

### Production readiness (production-readiness skill)

After **done** phase, before **post_ship**. Bruce asks in plain English — no codename required.

| Item | Location |
|------|----------|
| Skill | `.cursor/skills/production-readiness/SKILL.md` (vendored — `install.mjs --install`) |
| Output | `gothamFiles/docs/PRODUCTION-READINESS.md` |
| Phase | `production_readiness` in project-status.yml |

**Triggers:** done phase complete (Alfred proactively suggests), `current_phase: production_readiness`, or Bruce says e.g. *"can you do a production readiness check?"*

Alfred reads the skill, detects **delivery surfaces** (`delivery-surfaces.md`), uses NFR / ARCHITECTURE / CICD / OBSERVABILITY context, runs a **dynamic** audit (shared + per-surface checklists), delivers **Wayne Manor debrief**. See `intents.md` and `playbook-post-ship.md` → PHASE production_readiness.

### Bundled / optional skills

| Skill | When | Notes |
|-------|------|-------|
| `find-skills` | architecture procurement | Mandatory |
| **Context7 MCP** | F1, DX setup, backend/frontend loops, production readiness | **Mandatory when MCP server available** — see `context7.md` |
| **Cloud MCP** | `platform_ops` when `devops_required` | **Mandatory when detected** — see `cloud-mcp.md` |
| **Environment manifest** | after skill manifest approved | **ENVIRONMENT-MANIFEST.yml** — MCP, plugins, rules, hooks — see `environment-procurement.md` |
| `production-readiness` | after done phase | **Solstice (Kiran Singh)** — bundled with Alfred install |
| `grill-with-docs` | discovery sub-step 0 | Map to gothamFiles/, not CONTEXT.md |
| ponytail | always | `.cursor/rules/ponytail.mdc` — not npx install |
| tailwind-design | web/mobile NativeWind | `.cursor/rules/tailwind-design.mdc` when stack uses Tailwind/NativeWind — token discipline; RN StyleSheet projects use DESIGN-TOKENS constants instead |

---

## Context7 MCP (library documentation)

*"The manuals must be this year's edition, Master Bruce — not last decade's."*

Full rules: **`context7.md`**.

| Rule | Detail |
|------|--------|
| **When available** | Alfred **must** call `resolve-library-id` → `query-docs` before stack install/config/implementation |
| **When unavailable** | Log in `notes[]`; use official doc URLs; flag version risk to Bruce |
| **Versions** | Latest stable by default; Bruce pin in `CONSTRAINTS.md` overrides |
| **Tailwind v4** | CSS-first (`@import "tailwindcss"`, `@theme`) — verify via Context7; do not assume `tailwind.config.js` |

Record versions chosen in `DX_SETUP.md` after F1 foundation.

---

## Environment manifest (MCP, plugins, rules, hooks)

*"The loop needs more than skills, Master Bruce — connectors, hooks, and the Bat-computer must be on the manifest."*

Full rules: **`environment-procurement.md`**.

| Artifact | Role |
|----------|------|
| `gothamFiles/.gate/environment-procurement-plan.md` | Fox-generated checklist when skill manifest approved |
| `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml` | Canonical record — Bruce approves before cave |

| Rule | Detail |
|------|--------|
| **When** | After `SKILL-MANIFEST.yml` approved, before cave / feature_loop |
| **Alfred installs** | Ponytail, Tailwind rule, hooks, Bat-computer via `install.mjs --install` |
| **Bruce installs** | MCP servers and Cursor marketplace plugins (Cursor Settings) |
| **Scan** | `node scripts/alfred-fox.mjs --environment-scan --json` — includes `manifest_sync` (update + append detected rows) |
| **Cursor surfaces** | Orient exposes `cursor_agents`, `cursor_commands`, `cursor_surfaces_missing`; Robin payloads carry `reviewer_tasks` |

---

## Recovery Prompts

*"Every plan survives until it meets reality, Master Bruce. Here is how we recover."*

### Something went wrong mid-loop

```
Alfred, something went wrong with [FN / architecture / PRD].
Problem: [describe what happened]

Read project-status.yml. Tell me which step to re-run and give me the corrected prompt.
Do NOT reset any demo_approved: true field without asking me explicitly first.
```

### AI added features I did not commission

```
Alfred, read @gothamFiles/docs/FEATURE_LIST.md @gothamFiles/docs/OUT_OF_SCOPE.md @[the file with scope creep]

List every capability in that file with no matching F-id in FEATURE_LIST.md.
Move them to gothamFiles/docs/PROPOSED.md.
Tell me which loop to re-run to get a clean output.
```

### Un-approve a feature (regression found after demo_approved)

```
Alfred, FN regression found. Need to reopen it.
Problem: [describe what broke]

Read @project-status.yml @gothamFiles/docs/features/FN-[name].md

1. Set features[FN].demo_approved: false in project-status.yml
2. Remove or rename gothamFiles/.approvals/FN.demo → FN.demo.revoked (keep for audit)
3. Update ROADMAP.md — move FN from ✅ Completed back to 🚧 In Progress
4. If milestone was marked complete: set milestone status: in_progress
5. Tell me which sub-step caused the regression and give me the corrected loop prompt
6. Do NOT touch any other feature's approval status

Alfred, do not re-approve FN until Bruce says "I approve" after the fix is verified.
```

### Machine hanging after Alfred upgrade

```
System is hanging — can you do the needful
```

Alfred inspects `alfred.toml` and pins RAM-safe scheduler keys (`max_parallel_tasks=1`, Wave/Robin off). Coverage/smoke/converge stay on. Inspect only: `Check my Alfred config after upgrade`.

---

### I want to add a new feature

```
Alfred, read @project-status.yml @gothamFiles/docs/FEATURE_LIST.md @ROADMAP.md

I want to add: [describe the new feature]

Before adding, tell me:
1. Does it conflict with any existing feature?
2. Does it require architecture changes?
3. Which milestone does it belong to?
4. What F-id and build position?

Alfred, flag anything that concerns you about this addition.
Ask me to confirm before writing to any file.
```

### I want to drop a feature

```
Alfred, read @project-status.yml @gothamFiles/docs/FEATURE_LIST.md @ROADMAP.md

I want to remove F[N] — [name]. Reason: [my reason]

1. Move from FEATURE_LIST.md to gothamFiles/docs/OUT_OF_SCOPE.md
2. Remove from project-status.yml features array
3. Move from ROADMAP.md Planned section to ❌ Out of Scope
4. Check if its milestone is affected — update if needed
5. Tell me if any remaining features depended on FN

Ask me to confirm before writing.
```

### Correct-course (mid-milestone scope change)

```
Alfred correct-course

Change: [add / drop / reorder feature — describe]

Read @project-status.yml @gothamFiles/docs/FEATURE_LIST.md @ROADMAP.md

1. Impact on architecture, OpenAPI, in-progress loops
2. Which sub-steps to re-run per affected F-id
3. Sync FEATURE_LIST, ROADMAP, project-status.yml — confirm before writing
```

### Address tech debt

```
Alfred, read @project-status.yml

List all entries in tech_debt[].
For each, tell me:
1. Which feature and phase it came from
2. The shortcut taken
3. The suggested fix
4. Whether it is a security risk, a reliability risk, or cosmetic

Group by: [critical / important / cosmetic]
Ask me which items to schedule for the next milestone before touching any file.
```

### Check minimum context before starting a loop

```
Alfred, I am about to run [phase / sub-step / feature].
Tell me the minimum files I need to @-reference.
Explain why each is needed.
Tell me what I can safely leave out.
```

### Resume after a long break

```
Alfred, run.
```

Alfred reads `project-status.yml`, prints his status report including debt items, and tells Master Bruce exactly what to do next.

---

## Token Rules Alfred Follows

*"Precision in all things, Master Bruce. Including what we load into memory."*

| Rule | Why |
|------|-----|
| **Receipt after sub-steps** | `voice-economy.md` — ≤4 lines when work done; no diff recap |
| **LEAN activation** | `preflight.json` + `alfred-lean.md` only — never double-load intents/autonomy/voice-economy |
| Same chat while PEAK/GOOD | Rotate only when Fox marks DEGRADING/ROTATE/POOR |
| `@` only `preflight.json` → `files` | Bat-computer enforces max 5 paths |
| Skills from `preflight.json` → `skills` | Manifest layers — extra, not in the 5 |
| `--verify` after backend/frontend | Catches API hallucination vs OpenAPI |
| Skills: project skill + manifest subset per sub-step | Never load full manifest every loop |
| Constraints and NFR live in `gothamFiles/docs/` | Never pasted into prompts |
| Never repeat `@`'d file content in the prompt | It is already in context |
| `reference.md` on demand only | Not loaded in every loop chat |
| ROADMAP only when updating status | Not needed during build loops |
| Root files (README, CHANGELOG, ROADMAP) updated only at done phase or explicit sync | Not loaded mid-feature |

### Intent routing (natural language)

LEAN: intent routing is distilled into `alfred-lean.md`. FULL: read `intents.md` as source. Bruce speaks normally; Alfred routes to playbook, scripts, or global skills. Shortcuts are legacy fallback only.

See `intents.md` (FULL) / `alfred-lean.md` (LEAN) for the phrase → action table.

### Which Alfred file to load when

| Situation | Load |
|-----------|------|
| feature_loop / continue | `preflight.json` + `alfred-lean.md` (LEAN) |
| Bruce sends any message | LEAN: lean manifest; FULL: `intents.md` |
| Starting FULL session | `activation-modes.md` + playbook **section** |
| Bat-computer only | `node scripts/alfred-next.mjs` |
| Mid feature-loop | **only** `preflight.json` files + budgeted `skills[]` / `skill_slices[]` |

### All Alfred files (inside `.cursor/skills/alfred/`)

```
.cursor/skills/alfred/
  SKILL.md           ← invoke: Alfred
  intents.md         ← natural-language routing
  adaptive-interview.md← gap-driven interview (infer before ask)
  concerns-capture.md← Bruce declarations (stack, structure, product — any phase)
  character.md       ← voice, scan steps, standing orders
  playbook-new.md    ← phases + project-status schema
  playbook-retrofit.md
  reference.md       ← ROADMAP, milestones, skills, recovery
  robins.md          ← parallel work
  INSTALL.md         ← copy folder + "Alfred ready"
  onboarding.md      ← agent install flow
  install.mjs        ← self-contained installer (+ vendor/)
  HOW-TO-USE.md      ← human guide
  templates/project-status.yml.stub
scripts/alfred-next.mjs
scripts/alfred-gate.mjs
scripts/alfred-bootstrap.mjs
.cursor/rules/ponytail.mdc
.cursor/rules/tailwind-design.mdc
```

Typical session: skill `alfred` + `intents.md` = routed on Bruce's message without shortcut commands.
