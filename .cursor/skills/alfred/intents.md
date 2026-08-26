# Alfred — Intent Router

> **FULL / compiler source only.** LEAN loads `alfred-lean.md` + `preflight.json` — do **not** double-load this shard in LEAN.
> Natural language only — Bruce never memorizes commands.

## Decide (every message)

```
0. autonomy.md — Alfred proceeds unless Bruce blocks
1. Fox orient (silent): node scripts/alfred-fox.mjs --orient → orientation.json
2. LEAN or FULL from preflight.json / activation-modes
3. Declarations → concerns-capture same turn
4. Auto track inference (below) — do not ask Bruce which track
4a. **Track redirect:** if `orientation.json → track_redirect` and Bruce message matches fix/bug/nano signals while planning track active → offer bat-signal/nano once (`workflow-calibration.md` §1) before loading planning shards
4b. Auto workflow profile (`workflow-profiles.md`) — infer from brief; state in kickoff; baseline pass in discovery
4b2. **Adaptive delivery** — Fox sets `delivery_profile` + `delivery_summary`; Alfred skips phases/gates per tier (`adaptive-delivery.md`)
4b3. Auto engagement mode (`engagement-modes.md`) — Axis C: greenfield / retrofit / hybrid / cr / dual-track / migrate / rewrite / bau / hypercare / incident / prototype; persist `project.engagement_mode`; load intake playbook
4c. Skill layers — when CONSTRAINTS exist, Fox writes `skill-procurement-plan.md`; Alfred executes at architecture (`skill-procurement.md`)
4d. Environment — after skill manifest approved, Fox writes `environment-procurement-plan.md`; Alfred executes MCP/plugin/rule checklist (`environment-procurement.md`) → `ENVIRONMENT-MANIFEST.yml`
5. Match tables → route and EXECUTE (not plan-only)
6. Ambiguous → ONE question (*If I may — [A] or [B]?*)
7. Never re-ask locked decisions
8. Sub-step end → Fox verify evidence → gate → Receipt
```

---

## Auto track (autonomy — no question)

| Signals | Set `project.track` | Loop |
|---------|---------------------|------|
| *thinking*, *not sure*, *explore*, *what if*, *pros and cons* | `explore` | `playbook-explore.md` — **no yaml** |
| Client / ops problem narrative (manual process, paper handoff, legacy devices, gate/weighing/audit pain) without build commitment | `solution-forge` | `playbook-solution-forge.md` — **`PROPOSED-SOLUTION.md`**, no yaml |
| *client has a problem*, *suggest a solution*, *forge a solution*, *solution forge*, *what system should they use*, *analyze this problem*, *stress-test this operation* | `solution-forge` | Same — multi-persona forge + Tower on draft v0 |
| *fix*, *bug*, *broken*, *hotfix*, *regression* | `bat-signal` | bat-signal |
| ≤1 file, ≤2 ACs, no security touch (typo, rename, one-liner) | `nano` | NANO — bypasses source lock |
| Excel / spreadsheet / pasted feature table | `gotham` | **discovery only** — normalize to FEATURE_LIST · **no code** |
| Pasted / listed features (chat, doc, bullets) | `gotham` | **discovery only** — same as spreadsheet · **no code** |
| ≤8 features, stack declared, no compliance signal, **planning complete** (discovery + all PRDs + architecture + cave PASS) | `gotham-lite` + `complexity: lite` | gotham-lite build |
| GDPR/HIPAA/SOC2 in NFR | `oracle` | + compliance |
| Else greenfield / platform | `gotham` + `complexity: standard` | full pipeline |

## Auto engagement (Axis C — no question)

| Signals | Set `project.engagement_mode` | Intake |
|---------|-------------------------------|--------|
| Code exists, no FEATURE_LIST | `retrofit` | `playbook-retrofit.md` |
| *brownfield* / *existing codebase* / *existing repo* / *retrofit* | `retrofit` | `playbook-retrofit.md` |
| *change request* / *CR-* / *change order* / *SOW* | `cr` | `playbook-change-request.md` |
| *dual-track* / *requirements still changing* / *goalposts keep moving* / *scope keeps changing* / *client keeps changing* / *MVP isn't locked* / *build while discovering* | `dual-track` | `playbook-dual-track.md` |
| *client accepted* / *stakeholder accepted* (when client acceptance on) | stay | Fox `--client-accept --feature FN` → `.approvals/FN.client` |
| *security hardening* / *CVE remediation* / *pen-test fix* | `bau` or bat-signal | queue as P0–P1; gotham-lite if product change |
| *a11y remediation* / *accessibility debt* | `bau` or gotham-lite | thin PRD + a11y gate evidence |
| *freeze milestone* / *freeze M1 scope* | set `milestones[].frozen: true` | further adds → `cr` |
| *schema/data migration* / *backfill* | `migrate` | `playbook-migration.md` |
| *platform ops* / *set up production* / *hosting setup* / *deploy environment* | stay (phase `platform_ops` when `devops_required`) | `playbook-platform-ops.md` — skip when game-native / cli / no deploy |
| *cost model* / *infra cost* / *how much will this cost* | stay | update `COST-MODEL.md` + inform Bruce before tier changes |
| *scaling forecast* / *future infra* / *when do we need Kafka* / *when Lambda to EC2* / *when microservices* | stay | refresh `SCALING-FORECAST.md` (`scaling-forecast.md`) — phase roadmap + cost deltas + Bruce alert calendar |
| *rewrite* / *replatform* / *strangler rewrite* / *replace the monolith* | `rewrite` | `playbook-replatform.md` |
| *wrap legacy* / *new app on old API* / *strangler front* | `hybrid` | retrofit § Hybrid |
| *maintenance* / *BAU* / *LTS* / *triage* / *maintenance mode* | `bau` | `playbook-bau.md` |
| *keep this lightweight* / *stay lite* / *no more ADRs* | set `ceremony_tier: lite` in yaml | `workflow-calibration.md` §10 |
| *small website* / *landing page* / *brochure site* / *portfolio site* | infer `delivery_profile: micro`; state `delivery_summary`; load `adaptive-delivery.md` | skip design_system + platform_ops |
| *full ceremony* / *enterprise quality* / *upgrade delivery* | set `project.delivery_tier: standard` or `enterprise` in yaml | re-orient |
| *hypercare* / *warranty* / *go-live support* / *first 30 days* | `hypercare` | `playbook-hypercare.md` |
| *SEV* / *outage* / *incident* / *production down* | `incident` | `playbook-incident.md` |
| *prototype* / *PoC* / *throwaway* | `prototype` | `playbook-prototype.md` |
| *spec ready* / *spec supplied* / *build from spec* / *PRD attached* | `spec-ready` | `playbook-spec-ready.md` |
| Else new product | `greenfield` | discovery pipeline |

---

## Session

| Bruce says | Alfred does |
|------------|-------------|
| *Alfred ready* / *install* | `onboarding.md` → detect upgrade vs first install → install if needed. **Upgrade:** Fox `--orient` once, continue loop — do not reset kickoff. **First install:** `session-flow.md` step `idea`. After upgrade, if `ram_profile.hanging_risk`, mention once — do not auto-apply |
| *system is hanging* / *machine hanging* / *Cursor hanging* / *Windows frozen* / *RAM spike* / *apply RAM-safe config* / *System is hanging — can you do the needful* | Fox `--ram-safe` — pin scheduler keys in **all config layers** (`alfred.toml`, `custom.toml`, `custom.user.toml`). Never set `coverage_required`/`smoke_required`/`converge_required` false. Clears orient cache on success. Restore prior: `--ram-safe-restore` |
| *do the needful* (alone, no hang/RAM/upgrade context) | Ask one line: hanging/RAM spike or something else? If hang/RAM → `--ram-safe` |
| *check Alfred config* / *check my Alfred config after upgrade* | Fox `--ram-safe --check` → report `hanging_risk` + `override_sources`; apply only if Bruce then asks to fix |
| *restore RAM-safe* / *undo RAM-safe* | Fox `--ram-safe-restore` (uses `gothamFiles/.alfred/ram-safe-backup.json`) |
| *Alfred* / *hello* | Fox orient → read `workflow_current` → recap ≤2 lines → proceed |
| *Where were we?* / *status?* / *What's next?* / *What do I do next?* | If `orientation.json` exists, **read it only** — do not run Fox, do not edit `scripts/alfred-*`. If missing: Fox `--orient` (never `--recompute`). Report `workflow_*` + `bruce_action` (full `workflow-track.json` only if `workflow_track_stale` or compact fields missing) ≤4 lines. At demo: review it, then say *I approve* or describe changes. At `commit`: say *commit*. At `client_accept`: say *client accepted*. Do not execute work, propose the next feature, or patch Fox to make status work. |
| *Continue* / *Proceed* / *Go ahead* | **solution-forge** active and `PROPOSED-SOLUTION.md` missing → continue forge protocol · **solution-forge** + proposal on disk → kickoff/discovery from §8 · else execute lowest incomplete sub-step **within current phase** — never skip discovery → prd → architecture → feature_loop |
| *Wait* / *hold* / *stop* | Pause |
| *Why …?* / *explain* | `why-mode.md` |
| *cookbook* / *scenario prompts* / *cheat sheet* / *how do I say* / *open cookbook* | Append `cookbook: part2` to `gothamFiles/.gate/steering.md` → Fox `--orient` / `alfred-next` → load **only** `preflight.json → tagged_loads` (COOKBOOK pick-your-flow A–D, then Part 2). Clear `cookbook:` from steering after read. |
| *cookbook full* / *cookbook reference* | Same with `cookbook: full` → load full COOKBOOK (Part 3 reference — still tag-only) |
| *reference* / *yaml schema* / *ROADMAP format* / *recovery* | Append `reference: yes` to `gothamFiles/.gate/steering.md` → load `reference.md` via `preflight.tagged_loads` only |
| *stress-test* / *poke holes* / *steel-man* / *tower review* / *what kills this* | **Context:** client/ops manual-process pain → **Solution Forge** (`playbook-solution-forge.md`) · locked FEATURE_LIST / arch / stack → `tower-review.md` — Barbara (idea or technical) → Alfred summary |
| *stress-test this operation* / *analyze this problem* / *forge a solution* | `playbook-solution-forge.md` — not standalone Tower |
| *stress-test the idea* / *is this idea good* / *will this solve* / *poke holes in my idea* | `tower-review.md` — **idea review** mode |
| *stress-test the stack* / *stress-test the architecture* | `tower-review.md` — **technical review** mode |

---

## Tower review (Alfred-gated — Bruce does not name Barbara)

**Default:** `stress_review = on_request` in `alfred.toml`.

**Two modes:** **idea** (problem, fit, viability — kickoff/discovery) and **technical** (stack, arch, ADR).

```
1. Alfred reaches the post-FEATURE_LIST approval checkpoint OR a commit-grade technical lock
2. One butler concern line (voice-economy.md)
3. Offer once — idea: *stress-test the idea before we lock the feature list?*
   · tech: *Shall I ask Barbara for a Tower review?*
4. Bruce yes → tower-review.md · skip → proceed, no nag · wait → pause
5. Alfred synthesis + doc updates — Barbara never writes yaml or code
```

| Apply | Skip |
|-------|------|
| Idea / problem / scope after FEATURE_LIST draft, before approval/PRD | bat-signal, NANO, mechanical task |
| Arch / stack / tool lock | Already executing decided work |
| Bruce pulls *stress-test* / *poke holes in my idea* | explore until Bruce commits to one option |
| `stress_review = idea` — emphasize the post-FEATURE_LIST offer | feature_loop unless Bruce asks |
| `stress_review = architecture` at arch/ADR gate | |

**Not** Oracle compliance (`track: oracle` / Oracle superhero in `robins.md`).

---

## Explore (no artifacts)

| Bruce says | Alfred does |
|------------|-------------|
| *thinking about*, *not sure*, *explore*, *compare options* | `playbook-explore.md` — options only, no yaml |
| *map the codebase* / *what's in this repo* | Fox `--map` → discuss MAP-REPORT |

**Not explore:** operational client/process problems → **Solution Forge** below.

---

## Solution Forge (operational problem → polished proposal)

| Bruce says | Alfred does |
|------------|-------------|
| *My client…*, *they use paper…*, *manual process…*, *legacy device…* | `playbook-solution-forge.md` — persona stress-test → Tower on v0 → `PROPOSED-SOLUTION.md` |
| *forge a solution*, *solution forge*, *suggest a better system*, *analyze this problem* | Same |
| *proceed* / *let's build this* after a forge run | Read `PROPOSED-SOLUTION.md` §8 → kickoff or discovery — leave `solution-forge` track |

**Not Solution Forge:** *forge the idea* / *PRFAQ* → Harper Row · tech *X vs Y* → explore · existing FEATURE_LIST stress-test → Tower only.

**No yaml writes** until Bruce commits to build. Writes: `gothamFiles/docs/PROPOSED-SOLUTION.md`, `OPEN_QUESTIONS.md` (assumptions), `gothamFiles/.gate/solution-forge.json`.

---

## Optional discovery cast (Alfred offers once — Bruce yes / skip / wait)

| Bruce says | Alfred does |
|------------|-------------|
| *research this* / *investigate* / *what's out there* | Offer **Vicki Vale** → `playbook-vicki-vale.md` → `RESEARCH.md` |
| *PRFAQ* / *product brief* / *working backwards* / *forge the idea* | Offer **Harper Row** → `playbook-harper-row.md` → `PRODUCT-BRIEF.md` + `PRFAQ.md` |
| *grill* / *domain grill* | Offer **grill-with-docs** → `playbook-discovery.md` sub-step 0 |
| *skip research* / *skip PRFAQ* | Fox `--workflow-override --step vicki_research|harper_prfaq --value skip` |

Vicki and Harper never talk to Bruce directly — Alfred asks **one question at a time** for UNKNOWN gaps, then updates artifacts.

---

## Spec sync (natural language)

| Bruce says | Alfred does |
|------------|-------------|
| *spec drift*, *out of sync*, *reconcile spec* | Fox `--reconcile` → fix TRACEABILITY → Receipt |
| *track in GitLab* / *create issues* | Fox `--tasks-export` |
| Demo feedback changes behavior, scope, acceptance criteria, design tokens, architecture, constraints, or NFRs | Classify the durable decision → tell Bruce which source-of-truth artifact changes → update that artifact and project status **before** reworking code → reconcile traceability → re-demo |

---

## Project config (`alfred.toml` at repo root)

| Bruce says | Alfred does |
|------------|-------------|
| *turn off e2e* / *disable e2e* / *no e2e* / *skip e2e* | Set `e2e_required = false` in **`alfred.toml`** at repo root — **never** edit `package.json` scripts or test-runner config |
| *turn on e2e* / *enable e2e* | Set `e2e_required = true` in `alfred.toml` |
| *change Alfred settings* / *project config* / *set [key] off* / *set [key] on* | Edit matching key in **`alfred.toml`** (full catalog with comments); log override in `project-status.yml` → `notes[]` when it weakens a gate |
| *what Alfred settings* / *show config* | Summarize active keys from **`alfred.toml`** — do not dump entire file unless asked |

Install seeds **`alfred.toml`** only. Personal overrides: `gothamFiles/.alfred/custom.user.toml`.

**Editable by Alfred:** repo root product files (`src/`, `package.json`, `alfred.toml`, …) and everything under `gothamFiles/`. **Read-only:** deployed Alfred infrastructure (`.cursor/skills/alfred`, `scripts/alfred-*`, hooks) — enforced by Fox Lock when `protect_alfred_infra = true`.

---

## Environment / tooling (MCP, plugins, hooks)

| Bruce says | Alfred does |
|------------|-------------|
| *Alfred environment* / *environment setup* / *what MCP do we need* / *tooling checklist* | `environment-procurement.md` — read plan → present table → install Alfred-owned → record `ENVIRONMENT-MANIFEST.yml` |
| *environment?* / *what tools are missing* | Read manifest + `node scripts/alfred-fox.mjs --environment-scan --json` → list pending Bruce manual steps only |

**Optional slash commands** (same routing — never required): `/alfred-status` · `/alfred-proceed` · `/alfred-approve` · `/alfred-fix` · `/alfred-overnight` · `/alfred-environment` · `/alfred-ram-safe` — see `cursor-surfaces.md`.

---

## Overnight (standing order — opt-in)

| Bruce says once | Alfred does |
|-----------------|-------------|
| *run overnight on F2* / *headless patrol* | Set `headless_patrol = true` → `loop-patrol.md`; run deterministic patrol only with an executor configured, otherwise report `Blocker: patrol executor not configured` |

Demo still requires *I approve*.

---

## Declarations → `concerns-capture.md` (same turn)

Stack, scale, GDPR, design refs — same turn persist.

---

## Kickoff

Brief + opinion → `project-kickoff.md` → debrief → **kickoff gate:** *Shall I proceed?*
On *proceed*: set `phases.kickoff.status: done` in `project-status.yml`, then continue `session-flow.md` (Vicki → Harper → grill → FEATURE_LIST).

**Skip optional steps:** run Fox with `--workflow-override --step vicki_research|harper_prfaq|grill|tower_review --value skip`. Fox persists the override in `project-status.yml` and regenerates `workflow-track.json`; never edit that derived view directly.

**Feature list / PRD from Bruce (any format):** Excel, spreadsheet, bullets, full PRD paste → persist `SUPPLIED-REQUIREMENTS.md` → gap-scan → if sufficient, optional steps not recommended → on *proceed* normalize **FEATURE_LIST.md** (mandatory) — **never** scaffold on kickoff.

**Supplied requirements sufficient:** Alfred states Vicki / Harper / grill unnecessary (opinion), offers only if Bruce wants → *proceed* → FEATURE_LIST.

---

## Feature work

Infer F-id + lowest incomplete sub-step. **Execute** — Bruce approves demo only.

| Sub-step | Alfred does |
|----------|-------------|
| 0–4.5 | Playbook + Fox `--verify` after 3/4 |
| 5 / *I approve* | Fox `--demo-approve --feature FN` (never Write `.approvals`) + yaml |

When `orientation.json` → `wave_required: true` → dispatch Wave Tasks (no ask).

---

## Bat-signal (auto)

Repro → failing test → fix → Fox verify → **Steps to verify** → *bug fixed* / *I approve* → `--fix-approve` + `--fix-commit`. Max 5 iterations.

---

## Team mode → `team.md` (when `team.mode: team`)

| Bruce says | Alfred does |
|------------|-------------|
| *What's my work* / *What should I work on* / *my tasks* | Fox `--who` → list current developer's assigned incomplete features |
| *Team status* / *who owns what* / *who is working on what* | Fox `--team-status` → assignment table |
| *Assign F3 to [name]* | Update `assigned_to` in yaml; confirm receipt |
| *Who owns F3* | Read yaml → one-line answer |
| *[name] is leaving — redistribute* | Alfred proposes redistribution; one confirm |
| *Pair Alice and Bob on F4* | Set `assigned_to` + `paired_with`; both see it at orient |

---

## Design references & mockups → `design-tone.md` · `design-image-import.md`

| Bruce says | Alfred does |
|------------|-------------|
| Image attached + *convert to code/screen/app/page/mobile* | Load `design-image-import.md` → **triage first** (asset vs UI vs sketch) → clarify → convert |
| Photo/logo/illustration + *convert to code* (no UI chrome) | Triage **content-asset** → place `<img>` / `Image` — do not invent a screen |
| Login/dashboard mock + *convert* / *match this mockup* | Triage **app-ui** → fidelity ask once → deep extract → stack-native screen |
| *Change the color* / *make it blue* (after image convert) | Patch tokens + surfaces — keep structure (`design-image-import.md` Step 11) |
| *Like [site]* / *reference: [url]* | Append DESIGN.md References → extract patterns (`design-tone.md` Step 3) |
| *Review animations* / *motion feels sluggish* / *snappier* | Load `design-motion.md`; brownfield → MOTION-DEBT chunk fix |
| *No motion* / *disable animations* | DESIGN.md depth **none**; skip motion_craft layer |

---

## Design revision sweep (L3) → `design-sweep.md`

Global look/layout — **Alfred proposes** direction-lock; Bruce never dictates the ceremony.

| Bruce says | Alfred does |
|------------|-------------|
| *change entire design* / *redesign everything* / *new look and feel* / *reskin* | Classify **L3** → write `gothamFiles/.gate/design-sweep.json` (`stage: proposed`) → **tell Bruce** the direction-lock plan → wait *proceed* |
| *glassmorphism* / *new layout system* / *new brand* / *change the whole UI* / *L3* | Same — load `design-sweep.md` |
| *proceed* / *agree* (while `design_sweep.stage: proposed`) | `direction_lock` — design system + shared shell + reference screens only |
| *I approve* (while `direction_demo`) | Start `propagate` (checkpoints from `alfred.toml`) |
| *continue* (while `checkpoint`) | Next screen chunk from `design-sweep.json` |
| *What's next?* (sweep active) | Report `orientation.json → design_sweep` — do not invent product work |

Config SoT: `gothamFiles/.gate/design-sweep.json`. Knobs: `design_sweep_reference_screens`, `design_sweep_checkpoint_every` in `alfred.toml`.

---

## Scope change → `scope-change.md`

*Drop*, *add*, *pivot* — confirm only if destructive.

| Bruce says | Alfred does |
|------------|-------------|
| *change request* / *CR* / *change order* / *SOW delta* | `playbook-change-request.md` — formal CR packet before code |
| *go back to [Fx]* / *revive [Fx]* / *original [idea]* / *undo that pivot* | `scope-change.md` revert/revive flow → `pivot-log.md` |
| *how did we get here* / *show pivot history* / *what changed* / *pivot log* | Read `PIVOT-LOG.md` → summarise ≤5 lines → offer full log if > 5 entries |

---

## Ship · Recovery · Robins

| Bruce says | Alfred does |
|------------|-------------|
| *Wrap up* / *done* | done phase → suggest production readiness |
| *Production readiness* / *Solstice* / *are we ready for production?* | `production_readiness` — load Solstice skill + `delivery-surfaces.md`; audit detected surfaces only |
| *Production readiness* | Solstice skill |
| Parallel in orient | `robins-auto.md` — YES → Task dispatch |
| *Talk less* | Receipt mode |
| *Overnight* / *headless* / *unattended* | `loop-patrol.md` — process-level patrol; default stops before demo |

---

## Scripts (Alfred/Fox run — Bruce never taught)

| When | Command |
|------|---------|
| Every activation | Supported Fox orient operation |
| Every sub-step | `alfred-next.mjs` → `alfred-gate.mjs` |
| Explore / retrofit map | `alfred-fox.mjs --map` |
| Spec drift | `alfred-fox.mjs --reconcile` |
| Issue export | `alfred-fox.mjs --tasks-export` |
| Headless (opt-in) | `alfred-patrol.mjs` with configured executor; otherwise blocked |
| Spec query (Fox/CI) | `alfred-spec.mjs query --feature F2` |
