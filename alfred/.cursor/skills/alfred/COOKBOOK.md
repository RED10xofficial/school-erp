---
load_scope: never-lean
ai_use: Route via intents.md + preflight.json. Part 2 = Bruce sample prompts by scenario. Part 3 = gates, pipeline, Fox, config.
---

# Alfred Cookbook

> **load_scope: never-lean** — LEAN preflight skips this file; use HOW-TO-USE / DAY-1 / playbook shards.
>
> **Audience:** Master Bruce (humans) and Alfred agents (reference).
>
> | Part | Who reads it | Contents |
> |------|--------------|----------|
> | **[Part 1 — Quick start](#part-1--quick-start)** | Humans (once) | Four gates, first-message templates |
> | **[Part 2 — Scenario cookbook](#part-2--scenario-cookbook)** | Humans + AI | 27 intents with sample prompts — bugs, CR, design, rebuild, motion, … |
> | **[Part 3 — Reference](#part-3--reference)** | Deep dive | Cast, pipeline, Fox, config, recovery, glossary |
>
> **Companion guides:** [HOW-TO-USE.md](./HOW-TO-USE.md) · [DAY-1.md](./DAY-1.md) · [INSTALL.md](./INSTALL.md) · [intents.md](./intents.md)

---

## Table of contents

**Part 1 — Quick start**

- [Your four phrases](#your-four-phrases-only-gates-you-must-memorize)
- [First message templates](#first-message-templates)

**Part 2 — Scenario cookbook** *(sample prompts — say it your way)*

| # | Scenario | # | Scenario |
|---|----------|---|----------|
| [1](#1-install--alfred-ready) | Install | [15](#15-schemadata-migration) | Migration |
| [2](#2-session-control-status-vs-continue-wait-why) | Session control | [16](#16-dual-track-moving-requirements) | Dual-track |
| [3](#3-greenfield-new-project) | Greenfield | [17](#17-hybrid-new-ui-on-legacy-api) | Hybrid |
| [4](#4-brownfield-retrofit) | Retrofit | [18](#18-prototype--poc) | Prototype |
| [5](#5-spec-ready-build-from-client-prdspec-on-disk) | Spec-ready | [19](#19-incident--outage) | Incident |
| [6](#6-explore--brainstorm) | Explore | [20](#20-bau--maintenance--security-hardening) | BAU |
| [7](#7-fix-a-bug-bat-signal) | Fix a bug | [21](#21-hypercare--post-go-live) | Hypercare |
| [8](#8-nano-one-liner) | Nano | [22](#22-ship--production-readiness--post-ship) | Ship |
| [9](#9-build-a-feature-feature-loop) | Build feature | [23](#23-scope-change--pivot--revive-feature) | Scope change |
| [10](#10-change-request-cr) | Change request | [24](#24-team-mode) | Team mode |
| [11](#11-design-change--reskin--l3-sweep) | Design / reskin | [25](#25-overnight-patrol) | Overnight |
| [12](#12-motion-and-animations) | Motion | [26](#26-research--prfaq--grill--tower-review) | Research / Tower |
| [13](#13-mockup--screenshot--figma-import) | Mockups | [27](#27-config-alfredtoml--environment--mcp) | Config / MCP |
| [14](#14-replatform--rebuild-from-scratch-rewritestrangler) | Rebuild / replatform | | |

**Part 3 — Reference**

1. [What is Alfred?](#1-what-is-alfred)
2. [The Gotham cast](#2-the-gotham-cast-roles)
3. [How Bruce works](#3-how-bruce-works)
3b. [Activation modes](#3b-activation-modes-lean-vs-full)
3c. [Standing orders](#3c-standing-orders)
4. [What Alfred includes](#4-what-alfred-includes-features)
5. [Bundled skills](#5-bundled-skills)
6. [Install and bootstrap](#6-install-and-bootstrap)
6b. [Upgrade Alfred](#6b-upgrade-alfred-in-an-existing-project)
7–8. [Greenfield & brownfield recipes](#7-greenfield--new-project)
9. [Tracks, profiles, engagement modes](#9-tracks-profiles-and-engagement-modes)
10. [Full pipeline](#10-the-full-pipeline)
11. [Feature loop](#11-feature-loop-build)
12. [Bat-computer, Gatekeeper, Fox](#12-bat-computer-gatekeeper-fox)
13. [Loop & graph engineering](#13-loop-engineering-bat-loop)
14–16. [Patrol, team, enforcement](#14-overnight-patrol)
17. [Where files live](#17-where-files-live)
17b. [alfred.toml config](#17b-project-config-alfredtoml)
19. [Recovery](#19-recovery-and-troubleshooting)
20. [Glossary](#20-glossary)

---

## Part 1 — Quick start

**For humans:** Read this once, then open [Part 2](#part-2--scenario-cookbook) whenever you know *what* you want but not *how* to say it.

**For AI agents:** Route every turn through `intents.md` + `preflight.json`. Part 2 lists Bruce-facing sample phrases; Part 3 holds gates, paths, and Fox behavior.

### Your four phrases (only gates you must memorize)

| You say | When |
|---------|------|
| **proceed** / **go** / **yes** | Kickoff debrief · intent lock (sub-step 0) · engagement confirm · CR approve |
| **I approve** | After demoing a feature (or bat-signal verify) |
| **commit** | Sub-step 5.1 after demo (git workspaces) |
| **wait** | Pause anytime |

**Status vs execute:** *What's next?* / *status?* reports your next action only — **no work**. *Continue* / *proceed* executes the next Alfred-owned step.

### First message templates

**New product (greenfield):**

```
Alfred, I want to build [idea] for [users]. Stack: […]. Constraints: […].
What's your opinion, and how are we going to do this?
```

**Existing repo (retrofit):**

```
Alfred — this is an existing codebase. Survey it and set up the loop.
```

**Client spec on disk (spec-ready):**

```
Spec ready — build from the PRD on disk. Skip discovery interview if evidence is complete.
```

**Bug fix:**

```
Fix [symptom] — [what broke, for whom, since when].
```

**Design-only change:**

```
Design-only — no backend, no OpenAPI. [Describe the look change].
```

**Change request:**

```
Change request — [delta]. Estimate impact before code.
```

**Rebuild / replatform:**

```
Replatform slice by slice — parity tests before cutover. Engagement is rewrite.
```

**More motion:**

```
Make the app feel more polished — subtle fade-in on lists. Respect prefers-reduced-motion.
```

---

## Part 2 — Scenario cookbook

Natural language only — you never memorize script names. Each scenario lists **sample prompts** (starting points, not scripts). Alfred routes through `intents.md` every turn.

**Quick pick:**

| I want to… | Go to |
|------------|-------|
| Fix a bug | [§7 Fix a bug](#7-fix-a-bug-bat-signal) |
| Change design / reskin | [§11 Design change](#11-design-change--reskin--l3-sweep) |
| Add animations | [§12 Motion](#12-motion-and-animations) |
| Implement a CR | [§10 Change request](#10-change-request-cr) |
| Rebuild / replatform | [§14 Replatform](#14-replatform--rebuild-from-scratch-rewritestrangler) |
| Build from client PRD | [§5 Spec-ready](#5-spec-ready-build-from-client-prdspec-on-disk) |
| Build a feature | [§9 Build a feature](#9-build-a-feature-feature-loop) |
| Full phrase index | [Cheat sheet](#cheat-sheet) at end of Part 2 |

---

### 1. Install / Alfred ready

**When:** First session, or Alfred exists but hooks/scripts are missing.

**Sample prompts (say it your way):**

```
Alfred ready
Install Alfred in this project
Set up Alfred — I copied the skill folder
Bootstrap Alfred here
Alfred — make sure hooks and scripts are installed
```

**What Alfred does:**

- Runs `install.mjs --check` then `--install` (idempotent)
- Seeds Ponytail, Fox scripts, hooks, and `gothamFiles/` scaffold
- On brownfield (code exists, no FEATURE_LIST), sets retrofit intake — not greenfield discovery
- Reports install result; asks you to reload Cursor once for hooks

**Your gates:** Reload Cursor → describe what you're building.

**Avoid:** Expecting discovery or code during install.

**See also:** [onboarding.md](./onboarding.md) · [INSTALL.md](./INSTALL.md)

---

### 2. Session control (status vs continue, wait, why)

**When:** Any session — orient, pause, status, or resume.

**Sample prompts (say it your way):**

```
Alfred
What's next?
Where were we?
Status?
Continue
Proceed
Wait — hold there
Why did you skip OpenAPI on F3?
Explain the freeze ladder
```

**What Alfred does:**

- **Status** (*What's next?* / *status?*): reports phase, gate, blockers, your next action — **does not execute**
- **Continue** (*continue* / *proceed*): executes lowest incomplete sub-step in current phase
- **Wait**: pauses the loop
- **Why**: loads `why-mode.md`

**Your gates:** Use *What's next?* for status; *Continue* to execute; *wait* to pause.

**Avoid:** *Continue* when you only wanted a status report.

**See also:** [intents.md](./intents.md) § Session

---

### 3. Greenfield new project

**When:** New product; engagement `greenfield`.

**Sample prompts (say it your way):**

```
Alfred, I want to build a SaaS invoicing app for freelancers. Stack: Next.js, Postgres.
What's your opinion, and how are we going to do this?
Let's plan a new app — users can book studio time and pay online.
Solo dev, ship by September, Figma link in the brief.
Here are my requirements: [paste PRD]
Proceed — create the feature list from my PRD.
10 users, cost effective — React, Express, monorepo, Zustand.
Three of us — parallel feature ownership. No mobile v1.
```

**What Alfred does:**

- Kickoff debrief → waits for **proceed**
- Optional Vicki → Harper → grill → FEATURE_LIST → Tower → PRDs → architecture → cave → design_system → feature_loop
- Infers workflow profile and ceremony tier; pasted PRD → gap-scan → FEATURE_LIST on *proceed*

**Your gates:** *proceed* at kickoff · *proceed* at FEATURE_LIST · *I approve* at demo · *commit* at 5.1

**Avoid:** Expecting code before kickoff *proceed*; pasted features normalize to FEATURE_LIST only — no scaffold until cave PASS.

**See also:** [project-kickoff.md](./project-kickoff.md) · [playbook-discovery.md](./playbook-discovery.md)

---

### 4. Brownfield retrofit

**When:** Existing codebase, no Alfred loop docs; engagement `retrofit`.

**Sample prompts (say it your way):**

```
Alfred — this is an existing codebase. Survey it and set up the loop.
Retrofit: map reality into project-status and docs.
Brownfield — we have a working app but no FEATURE_LIST.
Map the codebase — what's in this repo?
We're retrofitting — audit existing UI for token drift first.
```

**What Alfred does:**

- Fox `--context` → `PROJECT-CONTEXT.md`; large repos → `--map` → `MAP-REPORT.md`
- Survey stack, routes, schema, tests; backfill FEATURE_LIST + STANDARDS.md
- Rejoins PRD → architecture → cave before new feature work

**Your gates:** *proceed* after survey · standard demo/commit gates

**Avoid:** Treating retrofit as blank-slate greenfield.

**See also:** [playbook-retrofit.md](./playbook-retrofit.md) · [design-audit.md](./design-audit.md)

---

### 5. Spec-ready (build from client PRD/spec on disk)

**When:** Client spec, SOW, or PRD already on disk with complete evidence; engagement `spec-ready`.

**Sample prompts (say it your way):**

```
Spec ready — build from the PRD on disk.
Build from spec — skip discovery interview.
PRD attached in gothamFiles/docs — start implementation.
Client supplied full requirements — fast path to build.
Proceed — evidence is complete, start feature loop.
```

**What Alfred does:**

- Fox checks `spec_ready_evidence` (FEATURE_LIST, PRDs, architecture, cave PASS, empty OPEN_QUESTIONS, non-TBD CONSTRAINTS/NFR)
- If incomplete: lists gaps — **no build**
- If complete: skips kickoff/discovery/PRD/arch when `planning_ceremony_required: false`
- Sub-step 0 reflect-back → *proceed* → design_system or feature_loop

**Your gates:** *proceed* at sub-step 0 · *I approve* at demo

**Avoid:** *Spec ready* when only README exists — Fox keeps greenfield until disk evidence passes.

**See also:** [playbook-spec-ready.md](./playbook-spec-ready.md)

---

### 6. Explore / brainstorm

**When:** Thinking or comparing — no yaml; track `explore`.

**Sample prompts (say it your way):**

```
I'm thinking about X vs Y — explore the options.
Not sure if we should build a SaaS or an internal tool — pros and cons.
What if we used Cloudflare Workers instead of a VPS?
Explore whether we need real-time or polling for notifications.
Map the codebase — what's in this repo?
```

**What Alfred does:** Options and trade-offs only — no FEATURE_LIST, no code. Map → Fox `--map`.

**Your gates:** *proceed* / *let's build X* when ready to commit to a direction.

**See also:** [playbook-explore.md](./playbook-explore.md)

---

### 7. Fix a bug (bat-signal)

**When:** Bug, regression, hotfix; track `bat-signal`.

**Sample prompts (say it your way):**

```
Fix the login redirect — users land on a blank page after OAuth.
There's a regression on checkout total — tax is doubled for EU addresses.
Hotfix: session timeout is wrong — people get logged out after 5 minutes.
Bat-signal: settings cards overflow on mobile.
The export CSV is missing the date column since yesterday's deploy.
Production bug: webhook retries fail silently on 429 responses.
```

**What Alfred does:** Repro → failing test → fix → Fox verify → numbered **Steps to verify** → commit on your confirm. Max 5 iterations.

**Your gates:** *bug fixed* / *verified* / *I approve* after you verify.

**Avoid:** Full feature_loop for a one-screen visual bug — use bat-signal or nano.

**See also:** [playbook-bat-signal.md](./playbook-bat-signal.md)

---

### 8. Nano one-liner

**When:** ≤1 file, ≤2 ACs, no security — typo, rename, single tweak.

**Sample prompts (say it your way):**

```
Nano: tighten header padding on Dashboard — desktop only.
Change the empty-state copy on /inbox to be friendlier.
Rename the env var from API_KEY to SERVICE_TOKEN.
Fix the typo in the footer — "Privacey" should be "Privacy".
Update the button label from "Submit" to "Save changes".
```

**What Alfred does:** No yaml/PRD; lint + typecheck; same verify → commit as bat-signal.

**Your gates:** *bug fixed* / *I approve* after verify.

**See also:** [intents.md](./intents.md) § Auto track

---

### 9. Build a feature (feature loop)

**When:** Planned F-id — OpenAPI → tests → backend → frontend → review → demo.

**Sample prompts (say it your way):**

```
Continue with F2
Continue with auth
Write the API contract for login
Write tests first for the billing feature
Implement the backend for F4
Build the UI for the dashboard
Review F2 before I demo it
The button should be primary — change the AC and rework
I approve
commit
```

**What Alfred does:** Sub-steps 0→5.1; Fox verify after 3/4; one feature at a time; demo feedback updates SoT before code.

**Your gates:** *proceed* at sub-step 0 · *I approve* at demo · *commit* at 5.1

**See also:** [playbook-feature-loop.md](./playbook-feature-loop.md) · Part 3 [§11](#11-feature-loop-build)

---

### 10. Change request (CR)

**When:** Formal CR, change order, or SOW delta; engagement `cr`.

**Sample prompts (say it your way):**

```
Change request — add SSO to the auth module per the client email.
Change request — billing needs multi-currency column on orders.
CR-003: new reporting table — estimate schema impact before code.
SOW delta — new reporting dashboard for finance.
Change order — replace PDF export with Excel export on F5.
Change request — UI surface only, no API changes.
Milestone is frozen — I need a CR for adding F8 notifications.
Proceed on CR-003 — approved by stakeholder.
```

**What Alfred does:**

- Fox `--cr-init` → `gothamFiles/changes/CR-NNN-slug/` (proposal, impact, estimate, delta)
- **Schema CR:** `impact.md` Data section (tables, indexes, backfill) → update `DATABASE.md` + PRD/OpenAPI **before** migration (`engineering-gates.md` §8.4, §9.2)
- Size **S** → nano/bat-signal · **M** → gotham-lite · **L** → full planning
- Your *proceed* → `--cr-approve` → then executes; archives after ship

**Your gates:** *proceed* on CR packet · *I approve* at demo

**Avoid:** Casual *add F7* under milestone freeze — routes to CR.

**See also:** [playbook-change-request.md](./playbook-change-request.md)

---

### 11. Design change / reskin / L3 sweep

**When:** Look-and-feel with no backend/API — nano, bat-signal, L1/L2/L3, or global sweep.

**Sample prompts (say it your way):**

```
Design-only — no backend, no OpenAPI.
Change the entire design — warmer palette, softer corners, less generic SaaS.
Reskin the app to match our new brand (I'll attach the guide).
Make it glassmorphism on the shell and sidebar — shared components first.
The whole app feels dated — show me 2 reference screens before rolling out.
L3: new typography and spacing across everything we've shipped.
Patches: primary button less loud; more breathing room in the hero.
Not a new feature — design system revision only.
```

**What Alfred does:**

- Classifies: nano · bat-signal · L1/L2/L3 · **L3 sweep** (global)
- L3 mid-project: `design-sweep.json` → direction-lock → reference screens → propagate in checkpoints
- Docs first (`DESIGN.md` → tokens → system) then code; skips OpenAPI/backend

**Your gates:** *proceed* on L3 plan · *I approve* on direction · *continue* at checkpoints

**Avoid:** *Add a new feature for the redesign* — pulls OpenAPI/converge.

**See also:** [design-sweep.md](./design-sweep.md) · [design-tone.md](./design-tone.md)

---

### 12. Motion and animations

**When:** Motion policy, transitions, polish, or motion-debt on UI projects.

**Sample prompts (say it your way):**

```
Make the app feel more polished — subtle fade-in on lists, gentle spring on the primary button.
Motion depth: subtle. Respect prefers-reduced-motion.
Checkout success should celebrate briefly, then settle — nothing bouncy.
Transitions feel sluggish on mobile — tighten duration and easing.
Add shared page transitions between tabs — minimal, not flashy.
Stagger card entrance on the dashboard — no layout shift.
No motion — disable animations project-wide.
Document MOTION-DEBT before we add new animations.
```

**What Alfred does:** Sets `motion_depth`; updates `DESIGN.md` § Motion; loads `design-motion.md`; optional `motion_craft` on 4.5; Impeccable animate when enabled.

**Your gates:** *proceed* on policy · *I approve* at demo · *no motion* disables layer

**See also:** [design-motion.md](./design-motion.md) · [design-audit.md](./design-audit.md)

---

### 13. Mockup / screenshot / Figma import

**When:** Implement from visual reference.

**Sample prompts (say it your way):**

```
Here's a mockup — match this layout for checkout (stack-native, our tokens).
@screenshot.png — implement this settings screen; no purple gradient default.
Import this Figma frame — extract tokens first, then build.
Refs in gothamFiles/design/refs/ — use for onboarding flow.
Turn this wireframe into RN — NativeWind, same rhythm as Home.
Like stripe.com/checkout — extract patterns, not colors verbatim.
UI-only from mockup — skip OpenAPI and backend.
```

**What Alfred does:** `design-image-import.md` → `DESIGN.md` → implement in locked stack.

**Your gates:** *proceed* after token plan · *I approve* at demo

**See also:** [design-image-import.md](./design-image-import.md)

---

### 14. Replatform / rebuild from scratch (rewrite/strangler)

**When:** Replace or extract from a living system; engagement `rewrite`.

**Sample prompts (say it your way):**

```
Replatform the monolith — extract billing slice by slice.
Strangler rewrite: new Next.js front, keep legacy REST API.
Replace the monolith — parity tests before cutover.
Rewrite auth — characterize legacy behavior first, then migrate routes.
Parallel run — old and new checkout for two weeks, compare outputs.
Engagement is rewrite — write REPLATFORM.md and plan the seam map.
Don't big-bang — one bounded context at a time with rollback.
```

**What Alfred does:**

- Survey → `REPLATFORM.md` seam map; confirm strategy A (strangler) / B (parallel) / C (cutover)
- Each slice = F-id with parity ACs (fixture + compare command)
- Compatibility tests before route changes; cutover checklist + rollback

**Your gates:** Confirm strategy · *proceed* on seam map · *I approve* per slice · confirm cutover window

**Avoid:** Whole estate in one F-id; delete legacy before parity demo.

**See also:** [playbook-replatform.md](./playbook-replatform.md)

---

### 15. Schema/data migration

**When:** Migration is the work; engagement `migrate`.

**Sample prompts (say it your way):**

```
Schema migration — move users table to the new auth service.
Backfill 2M rows from Mongo to Postgres with zero downtime.
Dual-write period then cutover for orders collection.
Migration project: inventory, rollback plan, dry-run on staging first.
Expand-contract migration for billing schema — no big-bang cutover.
```

**What Alfred does:** Inventory → plan → dry-run (`.gate/MN-dry-run.json`) → rollback drill → cutover checklist. Reuses migration safety (§9) and data architecture policy (§8.4) for every DDL step.

**Your gates:** *proceed* on scope · *I approve* after staging evidence · confirm prod cutover window

**See also:** [playbook-migration.md](./playbook-migration.md) · [engineering-gates.md](./engineering-gates.md) §8.4 · §9 · §9.2

---

### 16. Dual-track (moving requirements)

**When:** Requirements moving while building; engagement `dual-track`.

**Sample prompts (say it your way):**

```
Dual-track — build M1 while we keep discovering the rest.
Goalposts keep moving — tag unknowns as discovery backlog, keep building F2.
Freeze M1 scope — no more adds without a CR.
Client keeps changing scope — ship auth first, figure out reporting later.
```

**What Alfred does:** Tags `[discovery-backlog]`; offers freeze after 1st ship; FAIL after 2nd without freeze; new F-ids post-ship need CR.

**Your gates:** *freeze M1* when offered · CR *proceed* for adds under freeze

**See also:** [playbook-dual-track.md](./playbook-dual-track.md)

---

### 17. Hybrid (new UI on legacy API)

**When:** New surface on legacy APIs; engagement `hybrid`.

**Sample prompts (say it your way):**

```
New React app on the old REST API — don't rewrite the backend.
Wrap legacy — modern UI, same endpoints.
Strangler front — new Next.js shell calling existing microservices.
Engagement is hybrid — write LEGACY-BOUNDARY.md before architecture.
New mobile app on existing GraphQL — contract tests before features.
```

**What Alfred does:** `LEGACY-BOUNDARY.md` (Fox FAIL without it); F1 scaffolds new surface only; contract tests before dependents.

**Your gates:** *engagement is hybrid* if ambiguous · *proceed* on boundary doc

**See also:** [playbook-retrofit.md](./playbook-retrofit.md) § Hybrid

---

### 18. Prototype / PoC

**When:** Timeboxed spike; may discard; engagement `prototype`.

**Sample prompts (say it your way):**

```
Prototype — can we render 10k map points in RN under 100ms?
PoC only in prototypes/ — test Stripe Connect, throwaway code.
Timeboxed 8 hours — does WebRTC work for our use case?
Promote the prototype — normalize into FEATURE_LIST and build properly.
Discard the PoC — archive and delete the branch.
```

**What Alfred does:** Code under `prototype_path` only until *promote*; Fox Lock denies main product paths.

**Your gates:** *promote* to product · *discard* to abandon

**See also:** [playbook-prototype.md](./playbook-prototype.md)

---

### 19. Incident / outage

**When:** Production SEV; engagement `incident`; feature_loop frozen.

**Sample prompts (say it your way):**

```
SEV1 — production is down, login completely broken.
Outage: payment webhooks stopped an hour ago.
Incident — connection pool exhausted, 503s everywhere.
Hotfix under incident mode — minimal change only.
Incident resolved — write postmortem and restore prior engagement.
```

**What Alfred does:** Freezes non-incident work; bat-signal minimal fix; SEV1–2 postmortem within 48h; restores `prior_engagement`.

**Your gates:** *I approve* / *bug fixed* on fix · acknowledge postmortem

**See also:** [playbook-incident.md](./playbook-incident.md)

---

### 20. BAU / maintenance / security hardening

**When:** LTS, triage, CVE/a11y remediation; engagement `bau`.

**Sample prompts (say it your way):**

```
BAU mode — drain the maintenance queue this week.
LTS — dependency bumps and CVE fixes only.
Security hardening — remediate HIGH CVEs from last audit.
Pen-test fix: SQL injection in search — P0.
a11y remediation — fix focus traps on modals.
CVE remediation for lodash — patch and verify.
```

**What Alfred does:** `BAU-QUEUE.md`; P0 → incident; P1–P2 → nano/bat-signal; product change → gotham-lite thin PRD.

**Your gates:** *I approve* on user-visible fixes

**See also:** [playbook-bau.md](./playbook-bau.md)

---

### 21. Hypercare / post-go-live

**When:** Go-live warranty / first 30 days; engagement `hypercare`.

**Sample prompts (say it your way):**

```
Hypercare — first 30 days after go-live, prod defects only.
Go-live support until September 15 — no new features.
Warranty — fix prod issues same session for SEV1–2.
End hypercare — hand off to BAU.
Prod defect: dashboard blank for Safari users.
```

**What Alfred does:** `HYPERCARE.md`; SEV → incident; defects → bat-signal; new features → CR or next milestone.

**Your gates:** *I approve* on fixes · *end hypercare* at window end

**See also:** [playbook-hypercare.md](./playbook-hypercare.md)

---

### 22. Ship / production readiness / post-ship

**When:** All features demo-approved; done → production_readiness → **platform_ops** (when `devops_required`) → post_ship.

**Sample prompts (say it your way):**

```
Wrap up the project.
Production readiness check?
Can you do a production readiness audit?
Yes — run Solstice.
Set up production / platform ops / hosting setup.
How much will this cost? / update cost model
Run load test against staging.
Tag the release v1.0.0.
What's next after launch?
Triage tech debt for the next milestone.
Remove feature flags from F2.
```

**What Alfred does:** Done checklist (README, CHANGELOG, RUNBOOK, load test); Solstice offer; **platform ops** (COST-MODEL + PLATFORM-OPS + cloud MCP when on); post-ship milestone planning.

**Skip DevOps when:** game-native / cli / library without deploy — Alfred sets `devops_required: false` and skips platform ops.

**Your gates:** Accept Solstice offer · platform ops demo (*I approve*) · **you push** release tag to trigger deploy · *proceed* before billable infra changes

**See also:** [playbook-post-ship.md](./playbook-post-ship.md) · [playbook-platform-ops.md](./playbook-platform-ops.md) · [platform-ops.md](./platform-ops.md) · [cloud-mcp.md](./cloud-mcp.md)

---

### 23. Scope change / pivot / revive feature

**When:** Drop, add, pivot, reorder, revert mid-project.

**Sample prompts (say it your way):**

```
Drop F3 — we're not doing SSO in v1.
Add a billing feature to the list.
Change direction — SSO instead of password auth.
Go back to F2 / revive F4 / undo that pivot.
How did we get here? / show pivot history
Pivot to B2B — update constraints and PRDs.
```

**What Alfred does:** Impact report → confirm if destructive → `PIVOT-LOG.md`; formal SOW → CR playbook.

**Your gates:** *proceed* on destructive drops · CR *proceed* under freeze

**See also:** [scope-change.md](./scope-change.md) · [pivot-log.md](./pivot-log.md)

---

### 24. Team mode

**When:** Multiple developers; `team.mode: team`.

**Sample prompts (say it your way):**

```
Three of us — parallel feature ownership.
Team status / who owns what?
What's my work?
Assign F5 to Alice.
Bob is leaving — redistribute his features.
Pair Alice and Bob on F4.
```

**What Alfred does:** Fox `--who` / `--team-status`; updates assignments; Robins when `parallel_owners`.

**Your gates:** Confirm team mode at kickoff · confirm redistribution plans

**See also:** [team.md](./team.md) · [robins-auto.md](./robins-auto.md)

---

### 25. Overnight patrol

**When:** Unattended sub-steps until demo; opt-in standing order.

**Sample prompts (say it your way):**

```
Overnight — finish F3 through sub 4.
Run overnight on F2.
Headless patrol until demo.
Unattended until backend is green.
Where were we? (morning after patrol)
```

**What Alfred does:** `headless_patrol = true`; `alfred-patrol.mjs` with executor; stops before demo.

**Your gates:** One-time standing order · morning *I approve* on demo

**Avoid:** Unattended demo approval (unless explicit low-risk policy).

**See also:** [loop-patrol.md](./loop-patrol.md)

---

### 26. Research / PRFAQ / Grill / Tower review

**When:** Optional discovery before FEATURE_LIST, or on-demand stress-test.

**Sample prompts (say it your way):**

```
Research this before we lock features.
Investigate the market for studio booking apps.
Draft a PRFAQ — working backwards.
Grill this idea with grill-with-docs before FEATURE_LIST.
Domain grill — harvest edge cases, then FEATURE_LIST.
Stress-test the idea — what kills this product?
Poke holes in my idea before we lock the feature list.
Stress-test the stack / architecture before we commit.
Skip research / skip PRFAQ.
```

**What Alfred does:**

- **Vicki** → `RESEARCH.md` · **Harper** → PRFAQ · **Grill** → EDGE_CASES + FEATURE_LIST · **Tower** → kill/keep synthesis

**Your gates:** *yes* / *skip* / *wait* on offers · *proceed* into PRDs after grill/Tower

**See also:** [tower-review.md](./tower-review.md) · [playbook-vicki-vale.md](./playbook-vicki-vale.md)

---

### 27. Config (alfred.toml) / environment / MCP

**When:** Project toggles or tooling procurement.

**Sample prompts (say it your way):**

```
Turn off e2e for this project.
Enable e2e again.
Change Alfred settings — set stress_review to idea.
What Alfred settings are active?
Find skills for our stack.
Approve the skill manifest.
Alfred environment — what MCP do we need?
What tools are missing?
Stay lite — no more ADRs.
```

**What Alfred does:** Edits `alfred.toml` (never package.json for e2e); skill + environment procurement → manifests.

**Your gates:** *proceed* on manifest/environment plans

**See also:** Part 3 [§17b](#17b-project-config-alfredtoml) · [environment-procurement.md](./environment-procurement.md)

---

### Cheat sheet

| Phrase | Route |
|--------|-------|
| *Alfred ready* | Install |
| *What's next?* / *status?* | Report only — no execute |
| *Continue* / *Proceed* | Execute next step |
| *proceed* / *go* | Kickoff · intent lock · CR approve |
| *I approve* | Demo (or bat-signal verify) |
| *commit* | Feature commit gate |
| *bug fixed* / *verified* | Bat-signal/nano commit |
| *wait* | Pause |
| *Fix the bug* / *hotfix* | Bat-signal |
| *Design-only* / *no backend* | Design change — Part 2 §11 |
| *Change entire design* / *reskin* | L3 sweep |
| *Animate* / *subtle motion* | Part 2 §12 |
| *Match mockup* / *Figma ref* | Part 2 §13 |
| *change request* / *CR-* | Part 2 §10 |
| *schema migration* / *backfill* | Part 2 §15 |
| *DATABASE* / *index* / *denormalize* | Data architecture — `engineering-gates.md` §8.4 |
| *rewrite* / *replatform* | Part 2 §14 |
| *spec ready* / *build from spec* | Part 2 §5 |
| *dual-track* / *freeze M1* | Part 2 §16 |
| *Overnight* / *headless* | Part 2 §25 |
| *Production readiness* | Solstice (DevOps engineer) |
| *Platform ops* / *hosting setup* / *cost model* | `playbook-platform-ops.md` — skip for game-native / no deploy |
| *Turn off e2e* | `alfred.toml` |

**Declarations (any phase — captured same turn):**

```
I'm using React, Node, Express, Tailwind in a monorepo.
No mobile in v1. GDPR required.
10 users, cost effective.
Default normalized DB; denormalize only with ADR.
Three developers — parallel feature ownership.
Ship by 2026-09-01 — or none.
```


---

## Part 3 — Reference

Deep dive: cast, pipeline, Fox commands, config keys, recovery, glossary. For *what to say*, use [Part 2](#part-2--scenario-cookbook) instead.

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
| **Alfred voice** | Butler tone + Receipt mode (`.cursor/rules/alfred-voice.mdc`) — always on |
| **Code structure** | Portable baseline; tailored to project stack during architecture |
| **Rule harness** | `install.mjs` + `alfred-rules.mjs` — always-on + stack-conditional rules; refreshes `alfred-project.mdc` |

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
| **Solstice (Kiran Singh)** | DevOps engineer & production readiness | Pre-launch audit + cost/platform handoff (security, hosting, SEO, scale) | Via Alfred after *done* |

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
4. **Structured gaps → Cursor `AskQuestion`** — when a gap has 2–5 discrete answers (scale, peak concurrent, team size, schedule, design sources, realtime posture), Alfred pops Cursor's Q&A card with options + **Other** (free text); open-ended gaps stay in chat

**Bad:** You said *10 users, cost effective* → Alfred asks *"How many users?"*  
**Good:** Alfred infers monolith + small scale, then one **AskQuestion** popup or one chat question for the highest remaining gap — or drafts docs with zero questions.

---

## 3b. Activation modes (LEAN vs FULL)

Alfred loads different amounts of skill text each turn to save tokens. You never pick a mode — Fox sets it in `preflight.json → activation`.

| Mode | When | What Alfred loads |
|------|------|-------------------|
| **NANO** | ≤1 file, ≤2 ACs, no security | Target file only — no orient playbook, no yaml sub-steps |
| **EXPLORE** | Brainstorm / not ready to build | `playbook-explore.md` only — no yaml writes |
| **LEAN** | bat-signal, feature_loop, design_system, *continue*, execution | `alfred-lean.md` (compiled identity + gates) + `orientation.json` + `preflight.json` + max 5 `@` files + one playbook shard |
| **FULL** | Kickoff, discovery, architecture, *go deeper*, no yaml yet | Autonomy + intents + adaptive interview + one playbook section |

**Why Alfred sometimes feels terse:** In LEAN, Alfred skips full essays (`character.md`, `reference.md`, this COOKBOOK, `workflow-track.json`). Bulk plans live in `orientation-detail.json` — loaded only when architecture or procurement needs them.

**Bat-Loop chaining:** When `auto_proceed: true` and gates PASS, Alfred runs 2+ sub-steps in one session without *Shall I proceed?* between them — only kickoff, intent lock, and demo stop for you.

**Gotham-lite express:** `skip_observability_lite = true` skips sub-step 3.5 by default; skill-find ceremony may skip when stack presets fill layers — planning gates and demos remain.

Detail: `activation-modes.md`.

---

## 3c. Standing orders

Alfred raises **one warning per turn** when a situation matches — then logs your override in `project-status.yml → notes[]` if you proceed anyway. Not every activation; on demand per `standing-orders.md`.

| Category | Alfred may say once when… |
|----------|---------------------------|
| **Scope & planning** | >8 features in v1 · loop has no stop · interview skipped before arch · NFR missing · PRD missing before code · vague AC · supplied PRD makes research/grill unnecessary |
| **Architecture & stack** | Skipping architecture · F1 used for product capability · stack wiring without Context7 · stale config pattern · i18n=Y not in architecture · manifest not approved |
| **Build quality** | Frontend before OpenAPI · design skipped before frontend · `risk: high` without spike · no tests planned · lint/typecheck not clean · max iterations without green tests |
| **Gates & evidence** | Cave inspection FAIL · Gatekeeper FAIL · demo_approved without approval file · SAST CRITICAL/HIGH · a11y Critical/Serious · perf regression vs baseline · dependency CVE CRITICAL |
| **Demo & intent** | Feature approved but not committed · F(n) not git_committed blocking F(n+1) · demo rejected path · intent unclear · spec drift · pivot ≥3× on same F-id |
| **Team & schedule** | Team mode before onboarding complete · conflict-zone file touched by wrong dev · handoff pending >1 session · milestone/production overdue · greenfield schedule unresolved |
| **Ship & compliance** | Shipped without observability · done without Solstice · **platform_ops incomplete when devops_required** · compliance flag without Oracle · tech_debt[] without plan · skill manifest >30 days old |
| **Parallelism** | Wave/Robins available but sequential · headless standing order active |
| **Declarations** | New pref contradicts existing doc · Bruce declares prefs → captured same turn (`concerns-capture.md`) |
| **Risk autonomy** | `approval_policy = "risk"` + `machine_approval = true` — low-risk machine demo only after hard gates |

**Risk autonomy** is the only standing order you configure explicitly in `alfred.toml`. Everything else is Alfred's professional judgment — one line, no nagging.

Detail: `standing-orders.md`.

---

## 4. What Alfred includes (features)

### Discovery and planning

- Gap-driven interview (0–10 questions **only for unknowns**)
- **Cursor AskQuestion** — discrete gaps (users, peak concurrent, msg/s, team, schedule, design refs) as option cards + Other
- **Feasibility gate** — vague brief only → `FEASIBILITY.md` before FEATURE_LIST lock
- Feature list with F-ids, milestones, risk levels — **mandatory**
- Platform baseline pass (auth/RBAC + profile baselines e.g. ingest/webhooks)
- **Hot-path architecture signals** — when brief mentions live chat, commentary, broadcast, WebSocket: tag F-ids `realtime` / `fan-out`; fill NFR **Capacity profile** (peak concurrent + write rate)
- **Domain completeness passes** — associations, workflows, entity surfaces (list/search), role actions, reporting/analytics, compliance when PII
- Constraints, NFR, out-of-scope, open questions
- Optional **Vicki Vale** research → `RESEARCH.md` (never required)
- Optional **Harper Row** PRFAQ → `PRODUCT-BRIEF.md` + `PRFAQ.md` (never required)
- Optional domain grill (`grill-with-docs`) (never required)
- **Supplied PRD path:** gap-scan → optional steps waived (Alfred's opinion) → *proceed* → FEATURE_LIST
- Kickoff research lanes (stack / product / architecture / pitfalls)
- **Enterprise planning brief** — offline discovery/PRD package when ceremony tier is enterprise (`--planning-brief`)
- **Declaration contradiction scan** — new stack/scale prefs checked against existing docs same turn

### Requirements and design

- PRD per feature: user stories, binary ACs, security checklist
- **Per-feature architecture grill** (when `architecture_class: realtime` or `fan-out`): `## Architecture class`, `## Non-functional`, edge-case Category 9 (throughput); optional Barbara per hot F-id
- **Cross-PRD conflict detection** — overlapping ACs/entities → `PRD-CONFLICTS.md` before cave PASS
- Architecture docs: `ARCHITECTURE.md`, `DATABASE.md`, `CICD.md`, `OBSERVABILITY.md`, `DX_SETUP.md`, `SECURITY.md`, `TEST_STRATEGY.md`
- **`DATABASE.md`** — entities, access patterns, index table, **data design policy** (normalized default; denorm in register + ADR), integrity rules, denormalization register (`engineering-gates.md` §8.4)
- **`CONSTRAINTS.md`** — includes data design policy when project has a database
- **`## Feature architecture registry`** in ARCHITECTURE.md — write path, read path, ADR, load test per hot feature (Fox blocks cave if sync-DB flood on fan-out)
- **`INFRA-MANIFEST.yml`** — replica/worker/Redis/queue sizing + **cost estimates** synced from `COST-MODEL.md`
- **`COST-MODEL.md`** — when `devops_required`: monthly baseline/spike USD, client budget line, threshold → action → cost (`engineering-gates.md` §21)
- **`PLATFORM-OPS.md`** — when `devops_required`: deploy, backup/DR, monitoring, rollback (`playbook-platform-ops.md`)
- **`devops_required`** — Fox infers at discovery; **false** for game-native / cli / no deploy (`platform-ops.md`)
- **Cloud MCP procurement** — Cloudflare/AWS/Fly/Railway rows in `ENVIRONMENT-MANIFEST.yml` when hosted (`cloud-mcp.md`)
- **API versioning strategy** — `/v1/` paths, deprecation policy in ARCHITECTURE (mandatory for APIs)
- **Don gate** — stack not declared → `tech-stack-analyst` skill before architecture lock
- **SECURITY.md** — trust boundaries, auth model, multi-tenant isolation (RLS when applicable), HTTP headers
- ADRs for significant decisions (messaging, cache, workers)
- Design system + tokens (when profile requires UI)
- **Design craft shards** — tone, image-import, motion, brownfield audit (`design-tone.md`, `design-image-import.md`, `design-motion.md`, `design-audit.md`); sample Bruce phrases in [Part 2 §11–13](#part-2--scenario-cookbook)
- **i18n architecture gate** — when NFR `i18n: Y`, locale strategy before frontend
- Skill procurement → `SKILL-MANIFEST.yml` (+ `--skill-versions` staleness check)
- Environment procurement → MCP/plugins/rules checklist → `ENVIRONMENT-MANIFEST.yml`
- **Context7 verification** — stack wiring checked against current library docs before implementation

### Build loops (per feature)

- **`FN.execution.md`** — sub-step 0 execution packet (tasks, file ownership, risks)
- OpenAPI **before** implementation — **breaking-change detection** when `fN.yaml` already exists
- Tests that **fail first** → backend → observability → frontend
- Plan-check (every PRD AC mapped to a task before backend)
- **Requirements clarity** + **analyze** gates (competitor-hardening — AC/test alignment before backend)
- Handwritten source files stay at or below 300 lines; generated/vendor/migration files are exempt; Fox **`--doc-shard`** slices large files into `preflight.json → file_slices[]`
- Alfred dynamically tailors `.cursor/rules/code-structure.mdc` globs and UI terminology after the stack is locked
- Component-based UI stacks use one native UI unit per file; projects with schemas use one domain/entity per file
- Schema barrels (`schema/index.ts`) re-export only; they never define schemas
- **Database migration safety** — §9 dangerous SQL patterns; Bruce confirm before apply (engagement *migrate* adds dry-run + rollback JSON)
- **Data architecture gate** — Fox `validateDatabaseDocQuality` at cave; index drift CONCERNS (`engineering-gates.md` §8.4)
- **Query review** — sub-step 3 hot-path checks: N+1, pagination, indexes, tenant filters (`engineering-gates.md` §9.1)
- **Data ADRs** — denorm, materialized views, partitioning require ADR (`engineering-gates.md` §9.2)
- **Third-party API resilience** — timeouts, retries, circuit breakers when feature calls external services
- Flaky-test guard — a fail-then-pass result gets a 3rd confirming run before PASS
- **SAST gate** — semgrep/eslint security rules after sub-steps 3 + 4 when tool available
- **Automated a11y gate** — axe/pa11y on web profiles after sub-step 4
- **Perf regression gate** — F2+ bundle/p95 vs baseline during `--converge`
- Code review gate; human demo approval
- Design-gate spot-verify — Fox re-checks Impeccable's self-reported audit/critique findings, not just the stamp
- **`--rendered-quality`** — UI screenshot/contrast evidence when required
- Shared-component blast radius — a11y and perf regression checks widen to earlier screens/routes that import a component touched this sub-step
- Tech debt logging
- Impeccable shape/audit/critique for UI (when required)
- **Superpowers strict** — TDD/red-green discipline enforced on gotham/oracle tracks (default)

### Ship and operate

- ROADMAP, README, CHANGELOG, runbook, dependency audit
- Dependency license compliance (block/warn tiers alongside the CVE audit)
- Repo-wide secret scan at cave inspection and pre-commit
- **Incremental cave inspection** — only re-checks docs/artifacts changed since last PASS
- **Load test gate** at done when NFR has numeric p95/uptime targets → `PERF-milestone.md`
- Production readiness audit (Solstice — DevOps engineer) — proactive after **done**; **`post_ship_requires_solstice`** can mandate before post_ship
- **Platform ops** — after Solstice when `devops_required`: `COST-MODEL.md`, `PLATFORM-OPS.md`, cloud MCP or manual runbook; Fox blocks post_ship until `phases.platform_ops.status: done`
- Post-ship planning, tech-debt triage (`TECH-DEBT.md`), feature-flag cleanup audit
- **Milestone archive** — when all features in a milestone are demo-approved, Fox `--archive` moves artifacts to `gothamFiles/.archive/` (LEAN token savings)
- Conditional staging UAT checkpoint (web/saas only)
- Cost / budget estimate in architecture (skip for CLI/library)
- Analytics event taxonomy in every PRD (skip for non-user-facing tools)
- Legal / procurement checklist for enterprise / oracle tracks
- Explicit deployment executor docs in CICD — push/tag triggers deploy; Alfred prepares, Bruce configures secrets and pushes
- **Held-out benchmark** — adversarial quality suite (`alfred-benchmark.mjs`) for maker/regression
- **Session notes** — non-obvious gotchas appended to project skill after sub-steps with lessons

### Parallelism and autonomy

- **Robins** — Task subagent dispatch with file ownership DAG (auto only when `team.collaboration: parallel_owners`)
- **Wave** — ordered parallel task waves under the same parallel_owners rule
- **`--robin-payloads`** / **`--wave`** — fresh Task briefs with dependency edges + file ownership
- **Robin worktrees** — `--worktree-merge` delivers Robin output back to main branch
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

- Searches for stack-specific Agent skills (React, backend, ORM, **data** / DB performance, UI, WCAG, …)
- Resolves conflicts; presents `SKILL-MANIFEST.yml`
- You approve the manifest once
- Feature-loop sub-steps load only the skills listed for that sub-step (LEAN)

### Always-on rules (not skills)

These load on **every turn** (`alwaysApply: true`). Keep them short — skills carry procedural depth.

| Rule | Path | Purpose |
|------|------|---------|
| Ponytail (lazy senior / minimal diff) | `.cursor/rules/ponytail.mdc` | YAGNI, reuse-first, shortest diff |
| Alfred voice (butler tone) | `.cursor/rules/alfred-voice.mdc` | Master Bruce, Receipt mode, anti generic-AI drift |
| Code structure | `.cursor/rules/code-structure.mdc` | ≤300 lines/file; one UI unit or schema per file |
| Secrets safety | `.cursor/rules/secrets-safety.mdc` | No committed/logged credentials |
| Gate honesty | `.cursor/rules/gate-honesty.mdc` | Honest PASS/FAIL; Bruce approves demos only |
| Alfred project (generated) | `.cursor/rules/alfred-project.mdc` | Stack, phase, preflight token hints — refreshed by install / `fox --ide-rules` |

### Stack-conditional rules (globs only)

Installed when stack detection or `--profile` matches; **pruned** on reinstall if no longer applicable. Not `alwaysApply` — saves tokens on non-UI/backend turns.

| Rule | Path | When installed |
|------|------|----------------|
| Tailwind v4 token discipline | `.cursor/rules/tailwind-design.mdc` | Tailwind in estate, CONSTRAINTS, or UI profile |
| React / Next patterns | `.cursor/rules/react-patterns.mdc` | React/Next in stack or UI profile |
| API contracts | `.cursor/rules/api-contracts.mdc` | API stack (Express, FastAPI, OpenAPI, `--profile api`) |
| Graphify context-first | `.cursor/rules/graphify.mdc` | `graphify_enabled = true` in `alfred.toml` |

Detection lives in `scripts/alfred-rules.mjs` (vendor copy). Environment procurement lists active rules in `ENVIRONMENT-MANIFEST.yml`.

**Non-UI projects** (API, CLI, library) do **not** get Tailwind by default — only when the stack declares it.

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
| `.cursor/rules/` | Rule harness — always-on + stack-conditional (see §5) |
| `.cursor/hooks/` | Session + yaml + pre-source hooks |
| `scripts/alfred-*.mjs` | Bat-computer, Fox, Gatekeeper, patrol |
| `gothamFiles/` | Docs, gates, approvals |
| `project-status.yml` | Loop state |
| `alfred.toml` | Project config catalog (seeded on install) |

---

## 6b. Upgrade Alfred in an existing project

Use this when Alfred is **already installed** and you want a **newer Alfred** from the maker repo — including mid-project (e.g. F9 of F20). There is no separate `--upgrade` command: **redeploy + install** is the supported path.

### Mental model — two layers

| Layer | Examples | Upgrade strategy |
|-------|----------|------------------|
| **Alfred infra** (Alfred-owned) | `.cursor/skills/*`, hooks, rules, `scripts/alfred-*` | **Replace** — copy from fresh bundle |
| **Project state** (Bruce-owned) | `gothamFiles/`, `project-status.yml`, product code | **Keep** — never bulk-overwrite |

**Config vs loop state:**

| File | Holds | On re-install |
|------|-------|---------------|
| **`alfred.toml`** | Toggles: `e2e_required`, `smoke_required`, `graph_engineering`, … | **Merged** — missing keys appended from stub; your values preserved |
| **`project-status.yml`** | Phase, features, sub-step flags (`openapi: true`, `git_committed: true`, …) | **Not merged** — existing file kept as-is |

Per-feature flags (`e2e`, `openapi`, `demo_approved`, …) live **inside each `features[]` block** in `project-status.yml`. Install does not rewrite them. Project-wide E2E is controlled by **`alfred.toml` → `e2e_required`** plus `project.type: web-app`.

### Upgrade procedure

**1. Snapshot**

```bash
git checkout -b chore/alfred-upgrade
git add -A && git commit -m "chore: snapshot before Alfred upgrade"
```

**2. Rebuild bundle** (maker repo only)

```bash
node scripts/alfred-build-bundle.mjs
```

**3. Deploy into your project**

Copy the fresh `alfred/` folder to the project root, then:

```bash
cd alfred
node deploy.mjs
# or: node deploy.mjs --target /path/to/your-project
```

Deploy copies bundled skills, runs `install.mjs --install`, and removes the `alfred/` satchel in consumer projects.

**Optional clean copy** (removes orphan skill files dropped in newer Alfred):

```bash
rm -rf .cursor/skills/alfred .cursor/skills/production-readiness .agents/skills/caveman
# then run deploy.mjs again
```

**4. Reload Cursor** once (hooks must re-register).

**5. Post-upgrade Fox pass** (run gate **before** yaml backfill)

```bash
node .cursor/skills/alfred/install.mjs --check
node scripts/alfred-fox.mjs --doctor
node scripts/alfred-fox.mjs --orient --recompute
node scripts/alfred-gate.mjs
```

Note the gate FAIL/CONCERN lines — Alfred uses these to backfill only what is missing.

**6. Backfill `project-status.yml` in Agent** (gate-then-chat — not install)

Install merges **`alfred.toml`** automatically. It does **not** merge **`project-status.yml`** — that file is live loop state. Prefer **Fox gate first, then Alfred in chat** so only real gaps get filled and completed feature flags stay intact.

Paste in Agent (adjust project facts only if Alfred cannot infer them):

```
Alfred, we upgraded Alfred. Gate showed yaml gaps — backfill project-status.yml
with any new required keys from the current stub (.cursor/skills/alfred/templates/project-status.yml.stub).
Do not change completed feature progress flags (demo_approved, openapi, tests, backend,
frontend, code_review, etc.).
Infer which features were already committed from project-status.yml, git history, Fox
--feature-commit stamps, and .approvals/ — set git_committed: true only where evidence supports it.
Infer schedule, team, and design_sources from project-status.yml, alfred.toml, and CONSTRAINTS
— add defaults only where keys are missing.
Then run Gatekeeper and report PASS or remaining FAIL items.
```

Shorter variant when gate output is already in context:

```
Alfred, we upgraded Alfred. Backfill project-status.yml with any new required
keys from the current stub. Do not change completed feature progress flags.
Infer git_committed from project state and git — do not guess. Add missing
schedule/team/design_sources from what you already know about this project.
```

**7. Verify and resume**

```bash
node scripts/alfred-gate.mjs
```

Say **`Alfred ready`** when gate is PASS or acceptable CONCERNS. Alfred reads `orientation.json` and continues from your current phase/feature.

### What deploy + install replaces vs preserves

| Replaced / updated | Preserved |
|--------------------|-----------|
| `.cursor/skills/alfred/`, impeccable, production-readiness | `gothamFiles/docs/**`, openapi, design, `.approvals/` |
| `.agents/skills/caveman/` | `gothamFiles/.gate/*` (refreshed on orient, not deleted) |
| `.cursor/rules/` (harness + conditional stack rules) | `project-status.yml` (all feature progress flags) |
| `.cursor/hooks/*.mjs` | Product source, tests, `ROADMAP.md`, `CHANGELOG.md` |
| `scripts/alfred-*.mjs` (maker-only scripts removed) | `gothamFiles/docs/CONSTITUTION.md` if already present |
| `.cursor/hooks.json` — **merged** (new Alfred hooks added) | Your hook entries kept |
| `alfred.toml` — **merged** (new keys only) | Your toggle values |
| `.gitignore` / `.cursorignore` — missing patterns appended | Existing ignore lines |

Install **creates missing `gothamFiles/` directories** only — it does not overwrite PRDs, FEATURE_LIST, or gate artifacts.

### Backfilling `project-status.yml` — why chat, not install

| Approach | Use for | Why |
|----------|---------|-----|
| **`install.mjs --install`** | `alfred.toml` | Flat config toggles — safe to append missing keys |
| **Gate + Alfred in chat** | `project-status.yml` | Live state + per-feature flags — Alfred infers from `project-status.yml`, git, gate output, `.approvals/`, Fox stamps |

Do **not** delete and regenerate `project-status.yml`. Do **not** expect install to merge yaml like `alfred.toml`. Do **not** name F-id ranges in the prompt — Alfred derives shipped features from project config and disk evidence.

**Common gaps on mid-project upgrades:**

| Gap | Typical fix |
|-----|-------------|
| `git_committed: true` missing on F(n−1) | Alfred infers from git + Fox `--feature-commit` stamps; set only where evidence exists |
| `schedule.resolved: true` | Add `schedule:` block — `source: none` or `bruce` + `production_target` |
| Hot-path registry / capacity | After upgrade, live/chat projects need NFR Capacity profile + ARCHITECTURE registry if not already present — Fox REALTIME_ARCH scan |
| `design_sources.resolved: true` | Web/mobile: `status: none` or `provided` + `resolved: true` |
| `team.confirmed: true` | Usually satisfied if `phases.kickoff.status: done`; else set explicitly |
| New `alfred.toml` keys | Automatic on `install.mjs --install` — check install output for `merged` |

**Already-shipped features:** progress flags (`demo_approved`, `openapi`, `tests`, …) are **not** retroactively reset. New sub-steps (e.g. `e2e` sub-step 2.5) apply to **active and future** features unless you opt out via `alfred.toml`.

Full upgrade prompts: [§6b step 6](#6b-upgrade-alfred-in-an-existing-project).

### Upgrade troubleshooting

| Problem | Fix |
|---------|-----|
| Missing `alfred.toml` keys | `node .cursor/skills/alfred/install.mjs --install` |
| Gate FAIL on yaml keys never seen before | Backfill per table above; run `--gate` |
| F10 blocked — prior feature not `git_committed` | Set `git_committed: true` on F(n−1) or re-run commit gate |
| Stale `orientation.json` | `node scripts/alfred-fox.mjs --orient --recompute` |
| Hooks not firing | Reload Cursor; verify `.cursor/hooks.json` |
| Legacy `gothamFiles/.alfred/custom.toml` | Migrate values to repo-root `alfred.toml`; delete legacy file ([§17b](#17b-project-config-alfredtoml)) |

See also [§21.1 Installation](#211-installation) · [§19 Recovery](#19-recovery-and-troubleshooting).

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

**4. Answer only residual gaps** (one **AskQuestion** popup or one chat question per turn, or zero).

**4b. Live / realtime features:** If the brief mentions commentary, chat, or broadcast, expect AskQuestion on **peak concurrent** and **messages/sec**, then registry rows before cave PASS.

**5. Phases in order**

| Phase | You do | Alfred produces |
|-------|--------|-----------------|
| **discovery** | Review / fill gaps | `FEATURE_LIST`, `NFR`, `CONSTRAINTS`, `OUT_OF_SCOPE`, `CONSTITUTION` |
| **prd** | Review PRDs | `gothamFiles/docs/features/F*.md` |
| **architecture** | Approve skill + environment manifests | Arch docs, ADRs, manifests |
| **cave inspection** | Fix FAIL items | Gatekeeper PASS |
| **design_system** | Design interview; fix WCAG flags | `DESIGN.md` first, then tokens, DESIGN_SYSTEM, PRODUCT.md |
| **feature_loop** | Demo each feature → **commit** (git) | Code + tests per F-id |
| **done** | Review ship checklist | README, CHANGELOG, RUNBOOK, load test, release tag, milestone archive |
| **production_readiness** | Solstice audit | `PRODUCTION-READINESS.md` |
| **platform_ops** | Deploy & cost (when `devops_required`) | `COST-MODEL.md`, `PLATFORM-OPS.md`, `.gate/PO-*.json` |
| **post_ship** | Next milestone planning | Tech-debt triage, feature-flag cleanup, optional retro |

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
11. **`--discover-standards`** → `STANDARDS.md` — coding conventions inferred from the existing repo.
12. **`--change-init`** / **`--change-archive`** — brownfield change folders; deltas merge to `gothamFiles/specs/` on demo approval.
13. **Incremental cave inspection** — re-runs only changed docs on subsequent cave passes.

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
| **bat-signal** | Bug or tiny change (1–3 ACs) | Repro → fix → verify → **bug fixed** → Fox commit |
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

**Hot-path architecture** (live chat, commentary, broadcast, WebSocket, fan-out): Alfred tags F-ids in FEATURE_LIST, fills NFR **Capacity profile**, grills each hot PRD, writes **Feature architecture registry** + optional `FN-architecture.md`, sizes **`INFRA-MANIFEST.yml`**. Fox `REALTIME_ARCH` scan FAILs clarify/cave when capacity or registry is incomplete.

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
| **spec-ready** | Client spec/SOW/PRD on disk — skip discovery interview | `playbook-spec-ready.md` — Fox requires disk evidence before build |

Bruce never picks a mode — natural language only (*change request*, *brownfield*, *spec ready*, *freeze M1*, *hypercare*, *goalposts moving*, …). When `engagement_inference.needs_confirm`, Alfred states candidates once and waits — say *proceed* or *engagement is hybrid*.

**Fox teeth (high level):** dual-track freeze offer after 1st `demo_approved`, FAIL after 2nd without freeze; migrate needs dry-run + rollback JSON; rewrite needs `REPLATFORM.md` + parity; hybrid needs `LEGACY-BOUNDARY.md`; prototype product paths Fox-locked until *promote*; incident restores `prior_engagement` after SEV window. Opt-in `client_acceptance` is an engineering stakeholder stamp only — not commercial control.

**Product boundary:** Alfred is a product engineering loop, not RFP/PMO/SAFe/fixed-bid OS. See `OUT_OF_SCOPE.md` / `engagement-modes.md`.

### Ceremony tier (scale, independent of profile)

Profile picks **what kind** of thing you're building; tier picks **how much ceremony** a project of this size needs — orthogonal to each other. Fox infers tier from FEATURE_LIST size right after the baseline pass, and re-checks it at every milestone.

| Tier | Signal | What shrinks |
|------|--------|--------------|
| **lite** | ≤5 features, solo dev, no `oracle` | Architecture docs merge into one file; no standalone ADRs; cave inspection runs once |
| **standard** | 6–20 features, or team size 2+ | Full phase chain — the default depth |
| **enterprise** | 20+ features, `oracle`, or a large declared engagement | Adds `--planning-brief` offer (offline discovery/PRD package), blast-radius review every milestone, cross-team conflict zones |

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
- Hot-path features need Capacity profile + architecture registry before cave PASS (Fox `REALTIME_ARCH`)
- Keep handwritten source files ≤300 lines; Alfred tailors UI-unit and schema rules to the selected stack

---

## 11. Feature loop (build)

**Design-only / UI-only?** Do not open a full product feature for a reskin. Use [Part 2 §11 Design change](#11-design-change--reskin--l3-sweep) (nano · bat-signal · L1–L3 · UI-only skip). OpenAPI and backend are for contract/behaviour changes — not tokens and layout.

### Sub-steps (product features)

| Sub-step | Name | Output |
|----------|------|--------|
| **0** | Design prep | PRD `screens:` mapping (stack-native — no HTML mockups by default) |
| **0.5** | Spike | Spike doc if `risk: high` |
| **1** | OpenAPI | `gothamFiles/openapi/fN.yaml` — **skip** when UI-only / no contract change |
| **2** | Tests | Failing tests per AC |
| **2.5** | E2E | Playwright/Cypress journey tests (web-app only; skip via `e2e_required = false`) |
| **3** | Backend | Code until tests green — **skip** when UI-only / no API work |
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

## 11b. Commit convention

Alfred uses [Conventional Commits 1.0.0](https://www.conventionalcommits.org/) — Fox enforces on every automated commit.

### Three commit paths (do not confuse them)

| Path | When | Fox command | Example message |
|------|------|-------------|-----------------|
| **Per-task auto-commit** | Wave passes a task during build (`auto_commit = true`) | `--tasks --pass Tn` | `test(f2): add auth integration tests` |
| **Feature commit gate** | After demo approval, sub-step 5.1 (git workspaces) | `--feature-commit` | `feat(f2): add user authentication` |
| **Fix commit gate** | Bat-signal / nano after you say *bug fixed* | `--fix-commit` | `fix(checkout): redirect after oauth` |

**You say *commit* or *I approve* at 5.1** — Alfred syncs ROADMAP + CHANGELOG first, then Fox commits. Never skip between features when git is available.

### Message rules Alfred enforces

- **Imperative mood, lowercase** after the colon — `add login routes`, not `added login routes`
- **Scope** = lowercase feature id — `feat(f2): …` · `build(f1): …` for foundation scaffold
- **One logical change per commit** — no comma-separated fix lists in the description
- **Breaking changes** — you mark manually (`feat(api)!:` or `BREAKING CHANGE:` footer); Alfred does not infer them

Detail: `commit-convention.md`.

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

Fox is Alfred's silent technical arm. Bruce hears outcomes in Receipts — not command names. Full spec: `fox.md`.

#### Core (every session)

| Command | Purpose |
|---------|---------|
| `--orient` | Every activation — `orientation.json`, `STATE.md`, preflight |
| `--verify` / `--verify-evidence` | Proof for PASS claims → `verify-last.json` |
| `--doctor` | Fix yaml/disk drift |
| `--stuck` | Circuit breaker after 3× same **hard** FAIL |
| `--session-digest --append` | Append-only cross-session log (silent) |

#### Planning & clarify

| Command | Purpose |
|---------|---------|
| `--clarify` | ≤5 gaps before PRD (OPEN_QUESTIONS, domain completeness, REALTIME_ARCH) |
| `--research` | Kickoff research lanes |
| `--context` | Brownfield map → `PROJECT-CONTEXT.md` |
| `--map` | Large repo domain-chunk → `MAP-REPORT.md` |
| `--discover-standards` | RETROFIT → `STANDARDS.md` |
| `--planning-brief` | Enterprise offline planning package → `.gate/planning-brief.md` |
| `--contradiction-scan` | New declaration vs existing docs (concerns-capture turn) |
| `--skill-versions` | Stale skill manifest warning (>30 days) |

#### Feature loop gates

| Command | When |
|---------|------|
| `--requirements` | After sub-step 1 (OpenAPI) |
| `--analyze` | After sub-step 2 (tests) |
| `--plan-check` | Before sub-step 3 — every PRD AC → `FN-tasks.json` |
| `--verify` + evidence | After sub-steps 3 / 3.5 / 4 / 4.5 |
| `--sast` | After sub-steps 3 + 4 verify (when tool available) |
| `--a11y` | After sub-step 4 verify (web profiles, WCAG ≠ none) |
| `--design-gate` | Before demo (UI) |
| `--converge` | Before demo — AC coverage + traceability |
| `--perf-regression` | During `--converge` (F2+, baseline exists) |
| `--graph-check` | Before demo — `pre_demo_ready: true` |
| `--spot-verify` / `--design-spot-verify` | Re-validates verify claims + Impeccable stamp hashes |
| `--impeccable-audit` / `--design-critique` | Provenance-bound design stamps |
| `--guardrails --append` | Any FAIL — writes Signs silently |
| `--rework` / `--docs-reconciled` | Durable demo-feedback rework path |

#### Commits & fixes

| Command | Purpose |
|---------|---------|
| `--feature-commit` | Feature commit checkpoint after demo (5.1) |
| `--fix-pending` | Bat-signal repro stored → `fix-pending.json` |
| `--fix-approve` | You verified bug fixed → `.approvals/BS-{slug}.fix` |
| `--fix-commit` | Commit verified bat-signal / nano fix |
| `--tasks` / `--tasks --pass Tn` | Sync/pass Wave tasks (+ auto-commit when enabled) |

#### Team, Robins, worktrees

| Command | Purpose |
|---------|---------|
| `--who` / `--team-status` | Team mode identity + assignments |
| `--reserve` / `--release` | File reservation before sub-step 3/4 |
| `--robin-payloads` | Task briefs + DAG + file ownership |
| `--wave` | Fresh Wave payloads per pending task |
| `--worktree-merge` | Merge Robin deliverable from worktree |

#### Ship, reconcile, archive

| Command | Purpose |
|---------|---------|
| `--reconcile` | Spec drift + converge |
| `--tasks-export` | Export ACs to GitLab issues |
| `--demo-pack` | Stakeholder demo summary |
| `--environment-scan` | MCP/plugins checklist vs manifest |
| `--archive --milestone MN` | Move shipped milestone artifacts → `.archive/` |
| `--change-init` / `--change-archive` | Brownfield change folders |
| `--cr-init` / `--cr-approve` | Change-request packets under freeze |
| `--client-accept` | Opt-in client acceptance stamp |

#### Security & dependencies

| Command | Purpose |
|---------|---------|
| `--secret-scan` | Repo-wide secrets — cave + pre-commit |
| `--dependency-audit` | CVE scan — RETROFIT intake + new deps |
| `--license-check` | License compliance alongside CVE audit |

#### Token discipline (agent-facing)

| Command | Purpose |
|---------|---------|
| `--doc-shard` | Slices files >300 lines → `file_slices[]` in preflight |
| `--story-shard` | Task-scoped PRD slice for Wave |
| `--rendered-quality` | UI screenshot/contrast evidence stamp |
| `--context-bytes` | Ralph byte counter for context budget |

#### Patrol & metrics

| Command | Purpose |
|---------|---------|
| `--headless --once` | One patrol iteration prep |
| `alfred-patrol.mjs` | Overnight loop (requires executor) |
| `alfred-metrics.mjs --report` | Loop telemetry |
| `alfred-benchmark.mjs --json` | Held-out adversarial benchmark |

**Fox Lock:** Cursor hooks + receipt fingerprint — no PASS without fresh verify / spot-verify; product/test edits denied during planning and until docs-reconciled after demo rejection. **Alfred infrastructure is read-only** when `protect_alfred_infra = true` (default) — Write/Shell mutations of `.cursor/skills/alfred`, hooks, or `scripts/alfred-*` are denied even on bat-signal/nano. Agents edit `alfred.toml`, `project-status.yml`, `gothamFiles/`, and product paths only. Ceremony too heavy → toml knobs; same FAIL ×3 → STUCK for Bruce — never patch Fox. Task-level `auto_commit` (Conventional Commits) is separate from the feature commit gate.

Bruce hears: *"I've asked Fox to verify the cave"* — not the command names.

---

## 12b. Quality & hygiene gates (engineering-gates)

These gates live in `engineering-gates.md`. Alfred fixes most internally; you see standing-order warnings or Receipt blockers when Bruce action is needed.

| § | Gate | When it fires | Bruce may see |
|---|------|---------------|---------------|
| 1 | **Feasibility** | Vague brief only | Offer to spike before FEATURE_LIST |
| 1.1 | **Durable demo feedback** | Demo rejected | SoT doc update before code |
| 1.1a | **Intent debt** | 2× reject same F-id; **3×** escalates | Barbara or from-scratch PRD |
| 1.2 | **Architecture templates** | Stack declared at architecture | Missing doc sections block cave |
| 1.3 | **API versioning** | Any API project | `/v1/` + deprecation policy required |
| 2 | **Don gate** | Stack not declared | tech-stack-analyst before arch lock |
| 3 | **SECURITY.md** | Architecture | Trust boundaries, RLS, headers |
| 4 | **TEST_STRATEGY.md** | Architecture | Pyramid thresholds, DB isolation |
| 4.1 | **DX_SETUP** | No package.json | Verify commands documented |
| 6 | **Blast-radius review** | Before cave PASS | Shared component impact |
| 7 | **SLO + alert stubs** | NFR has numeric SLOs | OBSERVABILITY wiring |
| 7.1–7.3 | **`.env.example` · secret scan · deployable app** | Cave inspection | Missing env / secrets / entrypoint |
| 7.4 | **`post_ship_requires_solstice`** | Post-ship phase | Solstice mandatory when toml set |
| 7.5 | **Incremental cave** | Re-cave after changes | Only changed artifacts re-checked |
| 8 | **Cross-PRD conflicts** | Cave inspection | `PRD-CONFLICTS.md` |
| 8.1–8.3 | **Capacity · registry · architecture grill** | Hot-path features | REALTIME_ARCH FAIL |
| 8.4 | **Data architecture** | Cave + DB projects | DATABASE.md sections, pagination, tenant_id |
| 9 | **Migration safety** | Sub-step 3 migrations | Dangerous SQL; Bruce confirm |
| 9.1 | **Query review** | Sub-step 3 backend done | N+1, pagination, index, tenant filter |
| 9.2 | **Data ADR triggers** | Denorm / read models | ADR before schema change |
| 10 | **OpenAPI breaking change** | Sub-step 1, file exists | Version bump or ADR |
| 11 | **i18n implementation** | NFR `i18n: Y` | Locale files before demo |
| 12 | **Third-party API resilience** | External API calls | Timeouts/retries/circuit breaker |
| 13 | **GDPR / data retention** | Oracle track | Retention rules in SECURITY |
| 14 | **Competitor-hardening** | Sub-steps 0–4.5 | FN.execution, requirements clarity, converge |
| 15 | **SAST** | Sub-steps 3 + 4 verify | `SAST: N findings` or clean |
| 16 | **a11y** | Sub-step 4 verify (web) | WCAG violations block PASS |
| 17 | **Perf regression** | `--converge` F2+ | Bundle/p95 vs baseline |
| 18 | **Dependency audit** | RETROFIT intake, new deps | CRITICAL CVE blocks until proceed |
| 18.1 | **License compliance** | With dependency audit | GPL/AGPL conflicts |
| 19 | **Solstice** | Done phase | Production readiness audit |
| 21 | **Cost impact review** | `devops_required` + infra change | COST-MODEL; three-number brief to Bruce |
| 22 | **Platform ops** | After Solstice when hosted | PLATFORM-OPS + PO-staging gate |
| 20 | **Legal checklist** | Enterprise / oracle | Terms, privacy, procurement |

**Natural language when blocked:**

```
Why is SAST blocking F3?
Why did a11y fail on the dashboard?
What's the perf regression on F4?
Why did cave fail on DATABASE.md?
What's the query review blocking F3?
Why do we need a data ADR for this summary table?
```

Alfred names the gate, the artifact to fix, and whether you need to *proceed* past a CONCERNS or resolve a FAIL.

Detail: `engineering-gates.md`.

---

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
| Sub-agents | Robins, Wave, dual-task review — off when `sequential_dispatch` |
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
scripts/alfred-rules.mjs    ← rule detection + install (also in skill vendor/)
.cursor/rules/              ← ponytail, alfred-voice, code-structure, secrets, gate-honesty, alfred-project (+ conditional)
.cursor/hooks.json
```

### Project artifacts

```
gothamFiles/
  .approvals/       ← FN.demo
  .gate/            ← preflight, orientation, STATE, verify-last, guardrails
  .alfred/          ← custom.user.toml (personal, gitignored) only
  docs/             ← FEATURE_LIST, NFR, ARCHITECTURE, INFRA-MANIFEST.yml, features/, adr/
  openapi/          ← f1.yaml, f2.yaml, …
  design/           ← optional refs

Hot-path extras under `docs/features/`: `FN-architecture.md` (optional detail) · registry table lives in `ARCHITECTURE.md ## Feature architecture registry`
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
| `laptop_mode` | `true` | Skip per-edit verify during scaffold; demo gates stay strict; implies sequential dispatch |
| `max_parallel_tasks` | `1` (laptop) / `0` unlimited | Cap concurrent Task/Robin fan-out; `1` = main-thread only (M2-safe) |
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

> **Bruce invocation recipes:** [Part 2 — Scenario cookbook](#part-2--scenario-cookbook) (27 scenarios + [cheat sheet](#cheat-sheet)).

---

## 19. Recovery and troubleshooting

| Problem | Fix |
|---------|-----|
| Lost chat context | *Where were we?* — Fox STATE + yaml survive |
| Alfred re-asks known facts | Remind him; gap scan should skip |
| Gatekeeper FAIL | Fix artifacts or revert dishonest yaml flags |
| STUCK | Resolve cause Fox named; then *proceed* |
| Scope changed | *Drop F3* / *change direction* → pivot log |
| Design change forced OpenAPI / backend | Describe the look change naturally — Alfred should propose L3 sweep, not *add feature* ([Part 2 §11](#11-design-change--reskin--l3-sweep)) |
| Older screens fail design-gate after reskin | Expected — sweep re-baselines; do not reopen each old F-id |
| F1–F6 done, then full redesign mid-project | Alfred proposes direction-lock → you *proceed* → shell+refs → *I approve* → propagate with *continue* checkpoints; state in `design-sweep.json` |
| Lost mid-redesign after chat rotate | *What's next?* / *continue* — Fox reads `gothamFiles/.gate/design-sweep.json` |
| Hooks not firing | Reload Cursor; check `.cursor/hooks.json` |
| Agent skips gates | Run Gatekeeper manually; enable tier 3 |
| Context saturated | Fresh chat — Fox sets `new_chat_required` |
| Agent edited Alfred scripts instead of config | Say *turn off e2e* — Alfred must edit `alfred.toml`, not `package.json` or hooks |
| Missing config keys after upgrade | `node .cursor/skills/alfred/install.mjs --install` merges stub keys |
| Upgrade Alfred mid-project | Full path: [§6b Upgrade Alfred in an existing project](#6b-upgrade-alfred-in-an-existing-project) |
| Gate FAIL on new yaml keys after upgrade | Gate first, then paste upgrade backfill prompt — [§6b step 6](#6b-upgrade-alfred-in-an-existing-project) |
| F(n) blocked — prior not `git_committed` | Set `git_committed: true` on completed feature or run Fox `--feature-commit` |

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
| **design change (UI-only)** | Look/token/layout work with no API — nano / bat-signal / L1–L3 / UI-only skip; not a full product F-id ([Part 2 §11](#11-design-change--reskin--l3-sweep)) |
| **design-sweep.json** | L3 revision state — stages, screen inventory, checkpoints; Fox → `orientation.json → design_sweep` |
| **L1 / L2 / L3** | Demo patch tiers: local → pattern → global (Alfred proposes L3 direction-lock) |
| **demo_approved** | You tested and said *I approve* |
| **git_committed** | Feature commit checkpoint passed (`Fox --feature-commit`) |
| **bruce_next_action** | What *you* must say/do next; *What's next?* reports this only |
| **engagement_mode** | Axis C: greenfield / retrofit / hybrid / cr / dual-track / migrate / rewrite / bau / hypercare / incident / prototype / **spec-ready** |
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
| **AskQuestion** | Cursor structured Q&A popup — options + Other; Alfred uses for discrete gap interview |
| **architecture_class** | `crud` · `realtime` · `fan-out` — tags hot F-ids in FEATURE_LIST and PRD |
| **Capacity profile** | NFR section: normal vs event spike concurrent + write rate |
| **Feature architecture registry** | Table in ARCHITECTURE.md — write/read path, ADR, load test per hot feature |
| **INFRA-MANIFEST.yml** | Runtime sizing (replicas, workers, Redis/bus) — not MCP tooling |
| **REALTIME_ARCH** | Fox scan for live/chat/broadcast signals — triggers capacity + registry gates |
| **ENVIRONMENT-MANIFEST.yml** | Cursor MCP/plugins/hooks procurement — separate from infra sizing |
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
| **Feasibility gate** | Vague brief → `FEASIBILITY.md` before FEATURE_LIST lock |
| **Don gate** | Undeclared stack → `tech-stack-analyst` before architecture |
| **PRD-CONFLICTS** | Cross-feature AC/entity overlap resolved before cave PASS |
| **SAST / a11y / perf regression** | Fox `--sast`, `--a11y`, `--perf-regression` quality gates |
| **Incremental cave** | Re-inspection of only changed artifacts since last PASS |
| **Milestone archive** | Shipped milestone artifacts in `gothamFiles/.archive/` — not loaded in LEAN |
| **Planning brief** | Enterprise offline discovery/PRD package (`.gate/planning-brief.md`) |
| **FN.execution.md** | Sub-step 0 execution packet — tasks, ownership, risks |
| **STANDARDS.md** | RETROFIT coding conventions from `--discover-standards` |
| **TECH-DEBT.md** | Done/post-ship triage matrix from `tech_debt[]` |
| **PERF-milestone.md** | Load test results at done when NFR has numeric targets |
| **post_ship_requires_solstice** | toml knob — Solstice mandatory before post_ship |
| **alfred-lean.md** | Fox-compiled LEAN activation shard (identity + gates) |
| **orientation-detail.json** | Bulk workflow plan — loaded only when needed |
| **session-digest** | Append-only cross-session log Fox writes each sub-step |
| **file_slices[]** | Preflight sections when source files exceed 300 lines |
| **Superpowers strict** | TDD/red-green enforcement on gotham/oracle tracks |


---

## Further reading

| Topic | File |
|-------|------|
| Day-to-day how-to | `HOW-TO-USE.md` |
| First hour | `DAY-1.md` |
| Install | `INSTALL.md` |
| Activation modes (LEAN/FULL/NANO) | `activation-modes.md` |
| Standing orders (one-line warnings) | `standing-orders.md` |
| Concerns capture (declarations) | `concerns-capture.md` |
| Session flow | `session-flow.md` |
| Project kickoff | `project-kickoff.md` |
| Bat-Loop detail | `loop-engineering.md` |
| Graph layer | `graph-engineering.md` |
| Fox commands (full spec) | `fox.md` |
| Engineering gates (full spec) | `engineering-gates.md` |
| Project config (`alfred.toml`) | this file §17b · `templates/alfred.toml.stub` |
| Workflow profiles (Axis A) | `workflow-profiles.md` |
| Autonomy rules | `autonomy.md` |
| Overnight | `loop-patrol.md` |
| Engagement modes (Axis C) | `engagement-modes.md` |
| Scope change / pivot | `scope-change.md` · `pivot-log.md` |
| Demo feedback / intent debt | `engineering-gates.md` §1.1–1.1a |
| Feature commit convention | `commit-convention.md` |
| Post-ship ceremonies | `playbook-post-ship.md` |
| Environment / MCP procurement | `environment-procurement.md` |
| Skill procurement | `skill-procurement.md` |
| Context7 (stack doc verification) | `context7.md` |
| Design tone (L1/L2/L3) | `design-tone.md` |
| Design sweep (L3 propagate) | `design-sweep.md` |
| Team mode | `team.md` · `onboarding.md` |
| Robins / Wave | `robins.md` · `robins-auto.md` |
| Bat-Loop quality levers | maker `gothamFiles/specs/QUALITY-LEVERS.md` (maker) |
| Greenfield playbook index | `playbook-index.md` / `playbook-new.md` |
| Brownfield | `playbook-retrofit.md` |
| Feature loop shard | `playbook-feature-loop.md` |
| Natural language map | `intents.md` |
| Bruce invocation recipes | this file Part 2 |
| Domain grill | `playbook-discovery.md` (sub-step 0) + `grill-with-docs` skill |
| Gap interview + AskQuestion | `adaptive-interview.md` |
| Hot-path / REALTIME_ARCH gates | `engineering-gates.md` §8.1–8.3 · `playbook-architecture.md` registry |
| Data architecture / DATABASE.md | `engineering-gates.md` §8.4 · §9.1–9.2 · `playbook-architecture.md` |
| Vicki research | `playbook-vicki-vale.md` |
| Harper PRFAQ | `playbook-harper-row.md` |
| Tower / stress-test | `tower-review.md` |
| Edge-case harvest | `playbook-edge-cases.md` |
| Character & cast | `character.md` |
| Voice economy | `voice-economy.md` |
| Why-mode (deeper explain) | `why-mode.md` |
| Reference (paths, phases) | `reference.md` |

---

**Start now**

```bash
node deploy.mjs
```

Then in Agent:

```
Alfred, I want to build [idea] for [users] — [stack and constraints if you know them].
```
