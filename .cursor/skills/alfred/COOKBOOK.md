---
load_scope: never-lean
tag_load: part2
ai_use: Tag-only — Bruce says *cookbook* / *scenario prompts* OR steering `cookbook: part2`. Alfred loads preflight.tagged_loads (Part 2: pick-your-flow A–D first). Part 3 (*cookbook full*) on explicit tag only. Route via intents.md.
---

# Alfred Cookbook

> **Simple guide for Bruce.** Talk to Alfred in plain English in Agent chat. You do not need to learn script names.
>
> **Start here:** [Pick your flow](#pick-your-flow-first) — greenfield, brownfield, upgrade Alfred, or continue work. Each flow has the prompt to paste and the steps to follow.
>
> | Part | Read when | Contents |
> |------|-----------|----------|
> | **[Part 1 — Quick start](#part-1--quick-start)** | First time | Four gate phrases, optional shortcuts |
> | **[Part 0 — Feature index](#part-0--feature-index-start-here)** | Any time | Every Alfred feature → what to say |
> | **[Part 2 — Scenarios](#part-2--scenario-cookbook)** | You know the job, not the words | Flows A–D + execute pack + 32 situations |
> | **[Part 3 — Short reference](#part-3--short-reference)** | Deep questions | Pipeline, files, recovery — or say *reference* |

**Also:** [HOW-TO-USE.md](./HOW-TO-USE.md) · [DAY-1.md](./DAY-1.md) · [INSTALL.md](./INSTALL.md)

---

## Table of contents

**Start here — pick one flow**

- [Flow A — Greenfield](#flow-a--greenfield-new-product) · [Flow B — Brownfield](#flow-b--brownfield-existing-app) · [Flow C — Upgrade Alfred](#flow-c--upgrade-alfred) · [Flow D — Continue](#flow-d--continue-this-project)

**Part 1 — Quick start**

- [Four gate phrases](#your-four-phrases-only-gates-you-must-memorize)
- [Optional slash commands](#optional-slash-commands-same-as-talking)
- [Which flow? (short)](#which-flow-short)

**Part 0 — Feature index** *(phrase lookup)*

- [Every feature → what to say](#part-0--feature-index-start-here)

**Part 2 — Scenarios**

Flows: [A Greenfield](#flow-a--greenfield-new-product) · [B Brownfield](#flow-b--brownfield-existing-app) · [C Upgrade](#flow-c--upgrade-alfred) · [D Continue](#flow-d--continue-this-project)

| # | Situation | # | Situation |
|---|-----------|---|-----------|
| [1](#1-install--alfred-ready) | Install | [16](#16-dual-track-moving-requirements) | Dual-track |
| [2](#2-session-control-status-vs-continue-wait-why) | Session control | [17](#17-hybrid-new-ui-on-legacy-api) | Hybrid |
| [3](#3-greenfield-new-project) | New product | [18](#18-prototype--poc) | Prototype |
| [4](#4-brownfield-retrofit) | Existing code | [19](#19-incident--outage) | Incident |
| [5](#5-spec-ready-build-from-client-prdspec-on-disk) | Client spec ready | [20](#20-bau--maintenance--security-hardening) | Maintenance |
| [6](#6-explore--brainstorm) | Explore · [6b](#6b-solution-forge-client--operational-problem) Solution Forge | [21](#21-hypercare--post-go-live) | Hypercare |
| [7](#7-fix-a-bug-bat-signal) | Fix a bug | [22](#22-ship--production-readiness--post-ship) | Ship |
| [8](#8-nano-one-liner) | Tiny change | [23](#23-scope-change--pivot--revive-feature) | Scope change |
| [9](#9-build-a-feature-feature-loop) | Build a feature | [24](#24-team-mode) | Team mode |
| [10](#10-change-request-cr) | Change request | [25](#25-overnight-patrol) | Overnight |
| [11](#11-design-change--reskin--l3-sweep) | Design / reskin | [26](#26-research--prfaq--grill--tower-review) | Research / Tower |
| [12](#12-motion-and-animations) | Motion | [27](#27-config-alfredtoml--environment--mcp) | Settings / tools |
| [13](#13-image-to-code--mockup--screenshot--figma-import) | Image → code | [28](#28-codebase-memory-cbm) | Codebase memory |
| [14](#14-replatform--rebuild-from-scratch-rewritestrangler) | Rebuild | [29](#29-qa--uat-staging) | QA / UAT |
| [15](#15-schemadata-migration) | Data migration | [30](#30-multi-language-i18n) | Multi-language |
| | | [31](#31-micro-site--landing--brochure) | Micro-site / landing |
| | | [32](#32-upgrade-alfred--machine-hanging) | Upgrade / machine hanging |

**Part 3 — Short reference:** [pipeline](#the-pipeline) · [feature loop](#feature-loop-sub-steps) · [cast](#the-cast-one-line-each) · [files](#where-files-live) · [recovery](#recovery) · [more docs](#more-docs)

---

## Part 1 — Quick start

**Read once.** Then pick a [flow](#pick-your-flow-first). After Alfred is running, use [Part 0](#part-0--feature-index-start-here) or a [job scenario](#then-pick-a-job).

### Your four phrases (only gates you must memorize)

| You say | When |
|---------|------|
| **proceed** / **go** / **yes** | Kickoff · intent lock · CR approve |
| **I approve** | After you checked a demo (or bug fix) |
| **commit** | After demo, when Alfred asks for commit (sub-step 5.1) |
| **wait** | Pause anytime |

**Status vs work:** *What's next?* or *status?* = report only, no coding. *Continue* or *proceed* = Alfred does the next step.

### Optional slash commands (same as talking)

You can type these in chat instead of full sentences. They are **optional**.

| Type this | Same as saying |
|-----------|----------------|
| `/alfred-status` | *What's next?* / *status?* |
| `/alfred-proceed` | *proceed* / *continue* |
| `/alfred-approve` | *I approve* |
| `/alfred-fix` | *fix the bug* / hotfix |
| `/alfred-overnight` | *overnight* / headless patrol |
| `/alfred-environment` | *what tools are missing?* |
| `/alfred-ram-safe` | *system is hanging* / *apply RAM-safe config* |

Say **cookbook** to open this guide. Say **reference** for paths and yaml schema.

### Which flow? (short)

Pick **one**. Full steps: [Pick your flow first](#pick-your-flow-first).

| I am… | Flow | First prompt |
|-------|------|----------------|
| Empty / new product, no existing app | **[A Greenfield](#flow-a--greenfield-new-product)** | `Alfred, I want to build [idea] for [users]. Stack: […]. What's your opinion, and how are we going to do this?` |
| Existing app, first time adding Alfred | **[B Brownfield](#flow-b--brownfield-existing-app)** | `Alfred — this is an existing codebase. Survey it and set up the loop.` |
| Already have Alfred — copying a newer `alfred/` folder | **[C Upgrade](#flow-c--upgrade-alfred)** | Terminal `cd alfred && node deploy.mjs` → `Alfred ready`. Hanging: `System is hanging — can you do the needful` |
| Loop already installed — keep working | **[D Continue](#flow-d--continue-this-project)** | `What's next?` (report) or `Continue` (do the next step) |
| Client PRD already on disk | [§5 Spec-ready](#5-spec-ready-build-from-client-prdspec-on-disk) | `Spec ready — build from the PRD on disk.` |

After the loop is running (Flow D): `Fix [symptom]` · `Design-only — no backend` · `@login.png — convert this to a screen` · `Small website — no login, no database` · `SEV1 — checkout is down`.

---

## Part 0 — Feature index (start here)

**How to use:** First pick a [flow](#pick-your-flow-first). Then find your need in the tables. Copy a sample phrase into Agent chat.

### Setup — pick a flow

| I am… | Flow | Say / do this |
|-------|------|----------------|
| New product, empty repo | **A Greenfield** | After install: `I want to build [idea] for [users]. Stack: […]` |
| Existing app, no Alfred loop yet | **B Brownfield** | After install: `Survey this repo and set up the loop` |
| Already have Alfred, new portable bundle | **C Upgrade** | `cd alfred && node deploy.mjs` → reload → `Alfred ready` |
| Alfred already running here | **D Continue** | `What's next?` or `Continue` |
| Machine hanging after upgrade | **C** then RAM-safe | `System is hanging — can you do the needful` |

### Session and gates

| Feature | When | Say this (example) | Shortcut |
|---------|------|-------------------|----------|
| Install Alfred | First time in a project | `Alfred ready` | — |
| Upgrade Alfred | New portable bundle in an existing project | Copy `alfred/` → `cd alfred && node deploy.mjs` → reload → `Alfred ready` | — |
| Machine hanging / RAM | After upgrade, Cursor or Windows freezes | `System is hanging — can you do the needful` | `/alfred-ram-safe` |
| Check config after upgrade | Inspect without changing | `Check my Alfred config after upgrade` | — |
| Check status | Where am I? What do I do? | `What's next?` | `/alfred-status` |
| Continue work | Alfred should do the next step | `Continue` / `Proceed` | `/alfred-proceed` |
| Approve demo | You checked the feature works | `I approve` | `/alfred-approve` |
| Commit feature | After demo, git checkpoint | `commit` | — |
| Pause | Stop for now | `wait` | — |
| Explain | Why did Alfred do X? | `Why did you skip OpenAPI?` | — |
| Open this guide | Need sample phrases | `cookbook` / `scenario prompts` | — |

### Planning and discovery

| Feature | When | Say this (example) |
|---------|------|-------------------|
| New product | Greenfield app | `I want to build [idea] for [users]. Stack: […]` |
| Existing codebase | Brownfield / retrofit | `Survey this repo and set up the loop` |
| Client spec ready | PRD already on disk | `Spec ready — build from the PRD on disk` |
| Brainstorm only | Not ready to build | `Explore X vs Y — pros and cons` |
| Client ops problem | Need a proposal doc first | `Solution forge — analyze this operational problem` |
| Stress-test idea | Before locking features | `Stress-test the idea before we lock the feature list` |
| Stress-test architecture | Before locking stack | `Stress-test the stack` |
| Declare stack / rules | Any time you state prefs | `I'm using React, Node, Postgres. No mobile v1.` |
| Research (optional) | Market landscape | `Run Vicki research on competitors` |
| PRFAQ (optional) | Product narrative | `Write a PRFAQ for this product` |
| Domain deep dive (optional) | Complex domain | `Grill the domain before FEATURE_LIST` |

### Build and change

| Feature | When | Say this (example) |
|---------|------|-------------------|
| Build next feature | In feature loop | `Continue with F2` / `Write tests for auth` |
| Fix a bug | Hotfix / regression | `Fix login redirect — blank page after OAuth` |
| Tiny one-file fix | Typo, label, padding | `Nano: fix footer typo Privacy` |
| Change request | Formal CR / SOW delta | `Change request — add export to CSV` |
| Scope change / pivot | Change direction mid-project | `Pivot — drop F4, add reporting instead` |
| Dual-track | Requirements still moving | `Dual-track — freeze M1 scope` |
| Hybrid UI | New front on old API | `Hybrid — new app on legacy API` |
| Prototype / PoC | Throwaway spike | `Prototype only — validate search UX` |
| Replatform / rewrite | Replace system slice by slice | `Replatform — parity tests before cutover` |
| Data migration | Schema / backfill | `Schema migration with dry-run and rollback` |
| Micro-site / landing | ≤3 pages, no backend | `Small website — landing + about + contact. No auth.` |

### Design and UI

| Feature | When | Say this (example) |
|---------|------|-------------------|
| Reskin / design change | Look only, no backend | `Design-only — reskin dashboard, keep APIs` |
| Full design sweep | Change tokens app-wide | `Change entire design — new brand colors` |
| Motion / animation | Polish, micro-interactions | `Subtle fade-in on lists. Respect reduced motion.` |
| Image / mockup → code | Screenshot, Figma, PNG | `@mock.png — convert to React page, high fidelity` |
| Brownfield UI audit | Token drift in old app | `Audit existing UI for design token drift` |

### Ship, run, and operate

| Feature | When | Say this (example) |
|---------|------|-------------------|
| Production readiness | All features done | `Production readiness check` |
| Platform ops / hosting | Deploy, backups, monitoring | `Set up production / platform ops` |
| Cost model | Monthly infra cost | `What's the cost model for this stack?` |
| Scaling forecast | When to scale infra | `Scaling forecast — when do we need Redis or Kafka?` |
| Hypercare | First weeks after go-live | `Hypercare mode — warranty support` |
| BAU / maintenance | Ongoing fixes, CVEs | `BAU — security hardening pass` |
| Incident | Production down | `SEV1 — checkout is down` |
| Overnight patrol | Headless loop while away | `Overnight — run patrol on F3` |
| QA / UAT (staging) | Formal acceptance before ship | `Enable staging UAT for this web app` |
| Multi-language (i18n) | More than one locale | `We need English and Arabic — RTL too` |

### Team, tools, and memory

| Feature | When | Say this (example) |
|---------|------|-------------------|
| Team mode | Multiple human devs | `Three developers — parallel feature ownership` |
| Parallel Robins | Alfred dispatches sub-agents | *(automatic when team parallel)* — or `Use Robins for F2 backend` |
| Turn off e2e | Project setting | `Turn off e2e for this project` |
| Skill manifest | Approve extra skills | `Approve the skill manifest` |
| Environment / MCP | Missing tools | `Alfred environment — what MCP do we need?` |
| Codebase memory (CBM) | Map big / brownfield repo | `Install codebase memory` then `Index this project` |
| Skip CBM | Opt out | `Skip codebase memory` |
| Map codebase | Structural questions | `What calls the payment webhook?` |
| Stay lite ceremony | Less documentation | `Stay lite — no more ADRs` |
| RAM-safe after upgrade | Machine hanging / RAM spike | `System is hanging — can you do the needful` |
| Client accepted | Client/stakeholder sign-off (client-facing) | `Client accepted F2` |
| This is client work | Turns on client-acceptance after demo | `This is a client-facing engagement` |

**Note:** Graph engineering is **off by default**. Alfred does not ask you to enable it unless you opt in via `alfred.toml`.

---

## Part 2 — Scenario cookbook

Natural language only — you never memorize script names. Each scenario lists **sample prompts** (starting points, not scripts). Alfred routes through `intents.md` every turn.

### Pick your flow first

Find yourself in **one** row. Follow **only that flow**. Do not mix greenfield kickoff with a brownfield survey, and do not treat an upgrade as a first install.

| Flow | You are here if… | Paste / run this | Then you say |
|------|------------------|------------------|--------------|
| **[A Greenfield](#flow-a--greenfield-new-product)** | Empty repo or new product — no existing app | After deploy: see Flow A prompt | *proceed* → *proceed* (list) → *I approve* → *commit* |
| **[B Brownfield](#flow-b--brownfield-existing-app)** | Working app already in the repo; first time adding Alfred | After deploy: see Flow B prompt | *proceed* after survey → demo/commit later |
| **[C Upgrade](#flow-c--upgrade-alfred)** | Alfred already runs here; you have a newer portable `alfred/` | `cd alfred && node deploy.mjs` then `Alfred ready` | If hanging: RAM-safe prompt. *What's next?* = report only |
| **[D Continue](#flow-d--continue-this-project)** | Loop is already installed; you are mid-project | `What's next?` or `Continue` | Status vs work — see Flow D |
| Spec on disk | Client PRD/SOW already complete | `Spec ready — build from the PRD on disk.` | [§5](#5-spec-ready-build-from-client-prdspec-on-disk) |

---

### Flow A — Greenfield (new product)

**You are here if:** no existing product code (or you are starting from a blank folder). Not for an app that already runs.

**1. Install (once)**

1. Copy portable `alfred/` into the project root.
2. `cd alfred && node deploy.mjs` — wait until `alfred/` is gone (delete it from the project root if it stays).
3. Reload Cursor.
4. Say:

```
Alfred ready
```

**2. Start the product (paste, then fill the brackets)**

```
Alfred, I want to build [idea] for [users]. Stack: […]. Constraints: […].
What's your opinion, and how are we going to do this?
```

**3. Your gates (in order)**

*proceed* (kickoff) → *proceed* (feature list) → Alfred builds → *I approve* (demo) → *commit*

**Do not:** paste a brownfield survey prompt. Do not expect code before kickoff *proceed*.

**More prompts:** [§3 Greenfield](#3-greenfield-new-project) · [§1 Install](#1-install--alfred-ready)

---

### Flow B — Brownfield (existing app)

**You are here if:** the repo already has an app (`src/`, Next.js `app/`, `backend/`, `frontend/`, `web/`, or `mobile/`) and Alfred is not looping it yet. First-time Alfred on an existing codebase.

**1. Install (once)** — same as Flow A steps 1–4 (`Alfred ready`).

**2. Start the survey (paste)**

```
Alfred — this is an existing codebase. Survey it and set up the loop.
```

Other ways to say it: `Retrofit: map reality into project-status and docs.` · `Brownfield — we have a working app but no FEATURE_LIST.`

**3. Your gates**

*proceed* after the survey → later *I approve* / *commit* on new work. After install, describe the **existing repo** — Alfred surveys; this is not a new-product kickoff.

**Do not:** say `I want to build a new app…` as the first message (that is Flow A). Do not skip the survey.

**More prompts:** [§4 Brownfield](#4-brownfield-retrofit) · [§1 Install](#1-install--alfred-ready)

---

### Flow C — Upgrade Alfred

**You are here if:** this project already has Alfred (`gothamFiles/`, `scripts/alfred-*.mjs`) and you copied a **newer** portable `alfred/` folder in. Same flow if Cursor/OS hangs or RAM spikes after that update.

**1. Deploy the new bundle**

1. Copy the latest portable `alfred/` into the project root.
2. `cd alfred && node deploy.mjs` (skill-folder-only: from project root, `node .cursor/skills/alfred/install.mjs --install --prune-bundle`).
3. Wait a few seconds. `alfred/` should disappear — delete it from the **project root** if it remains. If `scripts/alfred-build-bundle.mjs` exists in a **client** repo, delete that file.
4. Reload Cursor. Say:

```
Alfred ready
```

**2. If the machine hangs / RAM spikes, paste**

```
System is hanging — can you do the needful
```

or `Apply RAM-safe config`. Inspect only: `Check my Alfred config after upgrade`.

**3. After upgrade**

`What's next?` / `status?` is **report only** — Alfred must not edit `scripts/alfred-*`. If status starts patching Fox, stop and redeploy.

**Do not:** keep `alfred/` after deploy. Do not edit Fox scripts to “fix” status. Install does **not** overwrite an old `max_parallel_tasks = 0` — say the hanging prompt.

**More detail:** [§32 Upgrade](#32-upgrade-alfred--machine-hanging)

---

### Flow D — Continue this project

**You are here if:** Alfred is already installed and you are mid-loop. You are not installing or upgrading.

| You want | Paste |
|----------|--------|
| Status only (no coding) | `What's next?` |
| Do the next step | `Continue` / `Proceed` |
| Pause | `wait` |
| After a demo you checked | `I approve` |
| Git checkpoint | `commit` |

Then pick a **job** below (bug, feature, CR, design, …).

**Do not:** run Flow A or B again unless you mean a new product or a first retrofit. Do not use *status?* as a cue to patch Fox.

**More:** [§2 Session control](#2-session-control-status-vs-continue-wait-why) · [Then pick a job](#then-pick-a-job)

---

### Then pick a job

After Flow A, B, or D is running — not instead of picking a flow.

| I want to… | Go to |
|------------|-------|
| Fix a bug | [§7 Fix a bug](#7-fix-a-bug-bat-signal) |
| Change design / reskin | [§11 Design change](#11-design-change--reskin--l3-sweep) |
| Add animations | [§12 Motion](#12-motion-and-animations) |
| Implement a CR | [§10 Change request](#10-change-request-cr) |
| Rebuild / replatform | [§14 Replatform](#14-replatform--rebuild-from-scratch-rewritestrangler) |
| Build from client PRD | [§5 Spec-ready](#5-spec-ready-build-from-client-prdspec-on-disk) |
| Build a feature | [§9 Build a feature](#9-build-a-feature-feature-loop) |
| Convert image / mockup to code | [§13 Image → code](#13-image-to-code--mockup--screenshot--figma-import) |
| Formal QA / UAT on staging | [§29 QA / UAT](#29-qa--uat-staging) |
| Multi-language app | [§30 i18n](#30-multi-language-i18n) |
| Landing / brochure / portfolio | [§31 Micro-site](#31-micro-site--landing--brochure) |
| Full feature index | [Part 0](#part-0--feature-index-start-here) |
| Full phrase index | [Cheat sheet](#cheat-sheet) at end of Part 2 |

### Execute pack — paste into Agent, then only speak at gates

Copy the **Start** line. When Alfred stops, use **Then** in order. Status anytime: *What's next?* Pause: *wait*.

Setup rows: **1 then 3** = Flow A · **1 then 4** = Flow B · **2** = Flow D · **32** = Flow C.

| # | Start (paste) | Then (only when Alfred asks) |
|---|---------------|------------------------------|
| 1 | `Alfred ready` | Reload Cursor → describe the job |
| 2 | `What's next?` | *Continue* to execute · *wait* to pause |
| 3 | `Alfred, I want to build a SaaS invoicing app for freelancers. Stack: Next.js, Postgres. No mobile v1.` | *proceed* (kickoff) → *proceed* (feature list) → *I approve* (demo) → *commit* |
| 4 | `Alfred — this is an existing codebase. Survey it and set up the loop.` | *proceed* after survey → same demo/commit gates |
| 5 | `Spec ready — build from the PRD on disk.` | *proceed* at intent lock if evidence complete |
| 6 | `Explore X vs Y — pros and cons. Do not write code.` | *let's build X* when you pick a direction |
| 6b | `Solution forge — my client uses paper at the gate then re-keys at the scale. Propose software.` | Review `PROPOSED-SOLUTION.md` → *proceed* / *let's build this* |
| 7 | `Fix the login redirect — blank page after OAuth since yesterday.` | Follow **Steps to verify** → *bug fixed* / *I approve* |
| 8 | `Nano: fix the footer typo Privacey → Privacy.` | *I approve* after verify |
| 9 | `Continue with F2` | *proceed* (sub-step 0) → *I approve* (demo) → *commit* |
| 10 | `Change request — add CSV export to F5 per the client email.` | *proceed* on CR packet → demo/commit |
| 11 | `Design-only — reskin the dashboard to match this brand. No backend.` | *proceed* on L3 plan · *I approve* on direction · *continue* at checkpoints |
| 12 | `Motion depth: subtle. Fade-in on lists. Respect reduced motion.` | *proceed* on policy → *I approve* at demo |
| 13 | `@login.png — convert this to a React screen. High fidelity. Our tokens.` | *proceed* after extract plan → *I approve* (side-by-side) |
| 14 | `Replatform — extract billing with parity tests before cutover.` | Confirm strategy → *proceed* on seam map → *I approve* per slice |
| 15 | `Schema migration with dry-run and rollback. Staging first.` | *proceed* on scope → *I approve* after staging evidence |
| 16 | `Dual-track — build M1 while we keep discovering reporting.` | *Freeze M1 scope* when offered |
| 17 | `Hybrid — new React app on the legacy REST API. Don't rewrite the backend.` | Confirm hybrid if asked → *proceed* on LEGACY-BOUNDARY |
| 18 | `Prototype only in prototypes/ — can we render 10k map points under 100ms?` | *promote* to product or *discard* |
| 19 | `SEV1 — production is down, checkout returns 503.` | *bug fixed* on hotfix → acknowledge postmortem |
| 20 | `BAU — security hardening. Remediate HIGH CVEs from the last audit.` | *I approve* on user-visible fixes |
| 21 | `Hypercare — first 30 days after go-live. Prod defects only.` | *I approve* on fixes · *end hypercare* when the window closes |
| 22 | `Production readiness check. Then platform ops and cost model.` | Accept Solstice → *I approve* platform ops → you push the git tag |
| 23 | `Pivot — drop F4 SSO, add reporting instead.` | *proceed* if the drop is destructive |
| 24 | `Three developers — parallel feature ownership.` | Confirm at kickoff · *What's my work?* / *Team status?* |
| 25 | `Overnight — finish F3 through backend. Stop before demo.` | Morning: *What's next?* then *I approve* (needs executor in `alfred.toml`) |
| 26 | `Stress-test the idea before we lock the feature list.` | *yes* / *skip* on research offers → *proceed* into PRDs |
| 27 | `Alfred environment — what MCP and skills do we need?` | *proceed* on manifests · *Approve the skill manifest* |
| 28 | `Install codebase memory` then after reload `Index this project` | *proceed* on CBM offer · *Skip codebase memory* to opt out |
| 29 | `Enable staging UAT for this web app. Run formal QA on F2.` | *I approve* on staging · *client accepted F2* if client-facing |
| 30 | `We need English and Arabic — RTL too. Plan i18n in architecture.` | Declare locales early → standard demo gates |
| 31 | `Small website — landing, about, contact. No login, no database.` | *proceed* kickoff/list → *I approve* on the running site |
| 32 | Copy latest `alfred/` → `cd alfred && node deploy.mjs` → reload → `Alfred ready`. If hanging: `System is hanging — can you do the needful` | `alfred/` should disappear · RAM-safe pins scheduler only |

**Client-facing extra (any build scenario):** `This is a client-facing engagement` once, then after demo `Client accepted F2`.

**Avoid teaching internals:** say the phrases above. Do not write `gothamFiles/.approvals` yourself — *I approve* is enough.

---

### 1. Install / Alfred ready

**Flow:** install step for [A Greenfield](#flow-a--greenfield-new-product) and [B Brownfield](#flow-b--brownfield-existing-app). If Alfred already runs here and you have a newer bundle, use **[Flow C](#flow-c--upgrade-alfred)** instead.

**When:** First session, or Alfred exists but hooks/scripts are missing.

**Sample prompts (say it your way):**

```
Alfred ready
Install Alfred in this project
Set up Alfred — I copied the skill folder
Bootstrap Alfred here
Alfred — make sure hooks and scripts are installed
```

**Portable bundle (recommended):** copy `alfred/` into the project root, then `cd alfred && node deploy.mjs`. Deploy installs skills/hooks/scripts and **removes `alfred/`** (if the folder is busy, removal finishes a few seconds after deploy exits — delete it from the project root if it remains). Then reload Cursor and say *Alfred ready*.

**What Alfred does:**

- Runs `install.mjs --check` then `--install` (idempotent)
- Seeds Ponytail, Fox scripts, hooks, and `gothamFiles/` scaffold
- On brownfield (existing `src/`, `app/`, `backend/`, … and no FEATURE_LIST), sets retrofit intake — survey, not a new-product kickoff
- Reports install result; asks you to reload Cursor once for hooks
- If existing `alfred.toml` still allows parallel fan-out, mentions hanging risk once — does **not** auto-rewrite scheduler keys

**Your gates:** Reload Cursor. Greenfield: describe what you are building. Existing codebase: describe the repo — Alfred surveys. If the machine hangs after upgrade, see [§32](#32-upgrade-alfred--machine-hanging).

**Avoid:** Expecting discovery or code during install. Do not edit `scripts/alfred-*` or `.cursor/skills/alfred` if something looks wrong — redeploy the bundle.

**See also:** [onboarding.md](./onboarding.md) · [INSTALL.md](./INSTALL.md) · [§32 Upgrade](#32-upgrade-alfred--machine-hanging)

---

### 2. Session control (status vs continue, wait, why)

**Flow:** [D Continue](#flow-d--continue-this-project).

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

- **Status** (*What's next?* / *status?*): reads current orientation — reports phase, gate, blockers, your next action — **does not execute**, does not run Fox, does not edit Fox scripts
- **Continue** (*continue* / *proceed*): executes lowest incomplete sub-step in current phase
- **Wait**: pauses the loop
- **Why**: loads `why-mode.md`

**Your gates:** Use *What's next?* for status; *Continue* to execute; *wait* to pause.

**Avoid:** *Continue* when you only wanted a status report. After an Alfred upgrade, *status?* is not a cue to patch `scripts/alfred-fox.mjs`.

**See also:** [intents.md](./intents.md) § Session

---

### 3. Greenfield new project

**Flow:** [A Greenfield](#flow-a--greenfield-new-product) — follow that card first (install, then this prompt).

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

**Flow:** [B Brownfield](#flow-b--brownfield-existing-app) — follow that card first (install, then survey). Do not start with a greenfield “I want to build…” prompt.

**When:** Existing codebase, no Alfred loop docs; engagement `retrofit`. Detects `src/`, Next.js `app/`, `backend/`, `frontend/`, `web/`, `mobile/` — not only `src/`.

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

**Avoid:** Treating retrofit as blank-slate greenfield. After *Alfred ready*, describe the existing repo — do not start a new-product kickoff.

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

### 6b. Solution Forge (client / operational problem)

**When:** Client or ops pain story — manual process, paper handoff, legacy devices, audit gaps — and you need a **polished software proposal** on disk; track `solution-forge`.

**Sample prompts (say it your way):**

```
My client is a fish oil plant — trucks weighed at gate, paper handoff to weighbridge, device has no search or edit…
Suggest a better system for gate weighing and net weight calculation.
Solution forge — analyze this operational problem and propose software.
Client uses paper at security then re-keys at the scale — what should we build?
Stress-test this operation and give me a proposed solution document.
```

**What Alfred does:** Maps as-is process → operational personas argue (gate security, operator, supervisor, …) + Stephanie/Tim/Barbara → Tower stress-test on draft v0 → writes **`gothamFiles/docs/PROPOSED-SOLUTION.md`**.

**Your gates:** Review the MD file → *proceed* / *let's build this* to start kickoff or discovery from §8 implied features.

**Not this:** *X vs Y* tech compare → explore · *forge the idea* / PRFAQ → Harper Row · *poke holes* on locked FEATURE_LIST → Tower only.

**See also:** [playbook-solution-forge.md](./playbook-solution-forge.md)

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

**Your gates:** *proceed* at sub-step 0 · *I approve* at demo · *commit* at 5.1 · *Client accepted F2* when client-facing

**Client-facing (optional, any feature):**

```
This is a client-facing engagement.
Client accepted F2
```

**See also:** [playbook-feature-loop.md](./playbook-feature-loop.md) · [Feature loop sub-steps](#feature-loop-sub-steps)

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

### 13. Image-to-code / mockup / screenshot / Figma import

**When:** Bruce attaches an image or cites refs on disk — convert to screen, page, or app UI; or import from Figma/mockups.

**Sample prompts (say it your way):**

```
@login.png — convert this to a mobile app screen (Expo + NativeWind).
Convert this screenshot to a React page — triage first, then our stack.
Turn this image into a login page — match layout, use our tokens.
Convert this wireframe to code — structural fidelity is fine for now.
Pixel-perfect on this dashboard mock — reference QA before demo.
Here's a mockup — match this layout for checkout (stack-native, our tokens).
@screenshot.png — implement this settings screen; no purple gradient default.
Here's our product photo — use it as the hero image; don't rebuild it as UI.
@logo.svg — content asset only; place it in the header nav.
Login mock with hero photo — composite: build the form, keep the photo as-is.
After convert: make the primary button blue and tighten spacing.
Change the color scheme — keep the layout from the mock.
Quick convert — no feature loop yet; ad-hoc map is OK.
Import this Figma frame — extract tokens first, then build.
Refs in gothamFiles/design/refs/ — use for onboarding flow.
Turn this wireframe into RN — NativeWind, same rhythm as Home.
Like stripe.com/checkout — extract patterns, not colors verbatim.
UI-only from mockup — skip OpenAPI and backend.
```

**What Alfred does:** `design-image-import.md` → persist refs → **triage first** (content-asset vs app-ui vs composite vs wire) → fidelity ask once → deep extract → image map (`FN-image-map.json` or `ad-hoc-image-map.json`) → stack-native convert → reference QA for High/Pixel. Content photos/logos → `<img>`/`Image` only — never invent a screen around a photo.

**Your gates:** *proceed* after token/extract plan · *I approve* at demo (High/Pixel: side-by-side ref vs built)

**See also:** [design-image-import.md](./design-image-import.md) · [design-tone.md](./design-tone.md)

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
When do we need Kafka? / scaling forecast / future infra
When should we move from Lambda to EC2?
Run load test against staging.
Tag the release v1.0.0.
What's next after launch?
Triage tech debt for the next milestone.
Remove feature flags from F2.
```

**What Alfred does:** Done checklist (README, CHANGELOG, RUNBOOK, load test); Solstice offer (audits detected surfaces — mobile-only, web+api, or full workspace); **platform ops** when `devops_required`; post-ship milestone planning.

**Skip DevOps when:** game-native / cli / library without deploy — Alfred sets `devops_required: false` and skips platform ops + scaling forecast.

**Your gates:** Accept Solstice offer · platform ops demo (*I approve*) · **you push** release tag to trigger deploy · *proceed* before billable infra changes

**Scaling forecast (when hosted):** After NFR scale is captured, Alfred writes **`gothamFiles/docs/SCALING-FORECAST.md`** — phase roadmap from small launch cohort through 12-month target: when to add Redis, move **Lambda→ECS/EC2**, introduce **SQS vs Kafka**, split monolith → modular monolith → selective microservices — each threshold with **Δ $/mo** and a Bruce alert calendar. Say *scaling forecast* anytime to refresh. Spec: maker repo `gothamFiles/specs/SCALING-FORECAST.md` · skill: `scaling-forecast.md`.

**See also:** [playbook-post-ship.md](./playbook-post-ship.md) · [playbook-platform-ops.md](./playbook-platform-ops.md) · [platform-ops.md](./platform-ops.md) · [scaling-forecast.md](./scaling-forecast.md) · [cloud-mcp.md](./cloud-mcp.md)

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

**When:** Optional discovery before FEATURE_LIST, on-demand stress-test, or **Solution Forge** (pre-build ops problem — see [§6b](#6b-solution-forge-client--operational-problem)).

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

- **Vicki** → `RESEARCH.md` · **Harper** → PRFAQ · **Grill** → EDGE_CASES + FEATURE_LIST · **Tower** → kill/keep synthesis · **Solution Forge** → `PROPOSED-SOLUTION.md` (persona forge + Tower on draft v0 — not post-FEATURE_LIST Tower)

**Disambiguation:** *stress-test this operation* / client manual-process pain → **Solution Forge** · *stress-test the idea* after FEATURE_LIST draft → **Tower** only.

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
Install codebase memory / CBM for this project.
Skip codebase memory.
Index this project.
Stay lite — no more ADRs.
System is hanging — can you do the needful
Check my Alfred config after upgrade
Apply RAM-safe config
```

**What Alfred does:** Edits `alfred.toml` (never package.json for e2e); skill + environment procurement → manifests. CBM install/procurement → [§28](#28-codebase-memory-cbm).

**Your gates:** *proceed* on manifest/environment plans; *proceed* on CBM install at architecture

**See also:** [§28](#28-codebase-memory-cbm) · [§32 Upgrade](#32-upgrade-alfred--machine-hanging) · [More docs](#more-docs) · [environment-procurement.md](./environment-procurement.md)

---

### 28. Codebase Memory (CBM)

**When:** Architecture / environment procurement (recommended for **all** projects). Biggest win on **retrofit** and brownfield — Alfred maps the estate before wide grep.

**What it is:** [codebase-memory-mcp](https://github.com/DeusData/codebase-memory-mcp) — local knowledge graph (calls, routes, modules, impact). Alfred uses MCP tools **before** broad Grep/Glob on source trees when `codebase_memory.ready`.

**Install (one time per dev per repo clone):**

| Step | Who | Action |
|------|-----|--------|
| 1 | Bruce | *proceed* when Alfred offers `mcp.codebase-memory` at environment procurement |
| 2 | Alfred | `Fox --cbm-install` → binary in `.cursor/bin/cbm/` (gitignored) + `.cursor/mcp.json` (launcher: `scripts/alfred-cbm-launch.mjs`) |
| 3 | Bruce | **Reload Cursor window** |
| 4 | Bruce | *Index this project* once in Agent chat |
| 5 | Alfred | Uses CBM for structural questions; targeted reads after graph narrows scope |
| 6 | First dev | Commit `alfred.toml`, `.cursor/mcp.json`, rule, `.gitignore` — **not** `.cursor/bin/` |

**New teammate after clone:** `install.mjs --check` or orient shows `binary_missing_local` → run `--cbm-install` on that machine → reload → index. mcp.json does not change per OS.

**Install failure:** Alfred shows error + retry; does **not** set `codebase_memory_enabled = false` in committed `alfred.toml`.

**Skip:** *skip mcp.codebase-memory* or *skip codebase memory* → logged in manifest; Alfred uses normal grep/read.

#### Sample prompts — install & setup

```
Proceed with codebase memory.
Install CBM for this project.
Alfred environment — what MCP do we need?
Skip codebase memory — I don't want CBM.
Index this project.
Is codebase memory ready?
Reload done — CBM should be connected now.
```

#### Sample prompts — Alfred uses CBM automatically

You do **not** need MCP tool names day-to-day. Ask naturally — Alfred routes structural questions through CBM when ready:

```
What calls the payment webhook?
Trace the auth flow from login to session cookie.
Where are all HTTP routes defined?
What's the blast radius if I change UserService?
Survey this codebase — stack, routes, and gaps.
Map dependencies for the billing feature before we implement F4.
What imports this module?
Find dead code around the legacy adapter.
```

**What Alfred does (when `codebase_memory.ready`):**

| Your question type | Alfred uses | Not first |
|--------------------|-------------|-----------|
| Calls, imports, routes, architecture | CBM: `get_architecture`, `search_graph`, `trace_path`, `detect_changes` | Repo-wide Grep |
| PRD, gates, yaml, specs | Read `gothamFiles/**` | CBM |
| Exact string / env var name | Grep or CBM `search_code` | — |
| Edit known file | Targeted `@` read after CBM narrows | — |

**Strict mode (default):** `codebase_memory_strict = true` — hook blocks broad Grep/Glob on `src/`, `apps/`, `packages/` when CBM is ready. SoT paths and Bruce `@` files stay exempt.

**Receipt hints:** Orient may show `CBM READY` or `CBM offered — environment procurement` in session context.

**Fox (Bruce never runs — Alfred only):**

```bash
node scripts/alfred-fox.mjs --cbm-scan --json
node scripts/alfred-fox.mjs --cbm-install --json
```

**Config (`alfred.toml`):**

| Key | Default | Effect |
|-----|---------|--------|
| `codebase_memory_auto_offer` | `true` | Offer at environment procurement |
| `codebase_memory_enabled` | `false` | Set `true` after install |
| `codebase_memory_query_first` | `true` | CBM before broad structural grep |
| `codebase_memory_strict` | `true` | Hook deny on broad source grep when ready |
| `codebase_memory_skipped` | `false` | Bruce opted out |

**Files:** `.cursor/mcp.json` (commit — launcher entry, OS-neutral) · `scripts/alfred-cbm-launch.mjs` (commit) · `.cursor/bin/cbm/` (gitignored, per-dev) · `.cursor/rules/codebase-memory.mdc`

**See also:** [environment-procurement.md](./environment-procurement.md) · [More docs](#more-docs) · `templates/alfred.toml.stub`

---


### 29. QA / UAT (staging)

**When:** Web or SaaS app needs formal user-acceptance on staging — not just a demo. Enable with `staging_uat = true` in `alfred.toml` or say it explicitly.

**Sample prompts:**

```
Enable staging UAT for this project.
Run formal QA on F2 before client sign-off.
UAT on staging — exercise all PRD paths with evidence.
Client needs acceptance testing before we ship.
```

**What Alfred does:** Sub-step 5.05 — test matrix, Fox verify, smoke, a11y, converge; writes `gothamFiles/docs/qa/FN-uat.md`; invites you only when evidence passes.

**Your gates:** *I approve* after you verify on staging · *client accepted F2* when client-facing

**See also:** [playbook-qa.md](./playbook-qa.md)

---

### 30. Multi-language (i18n)

**When:** Product needs more than one language or RTL.

**Sample prompts:**

```
We need English and Spanish — plan i18n in architecture.
Multi-locale app — Arabic RTL and English.
Add French translations for F3 before demo.
```

**What Alfred does:** Locale strategy in architecture; locale-sensitive AC in PRDs; tests and smoke include alternate locale when required.

**Your gates:** Standard demo gates · declare locales early (not TBD in NFR)

**See also:** [playbook-i18n.md](./playbook-i18n.md)

---

### 31. Micro-site / landing / brochure

**When:** ≤3 pages, no auth, no database — landing, portfolio, brochure, static marketing. Fox sets `delivery_profile: micro`.

**Sample prompts (say it your way):**

```
Small website — landing, about, contact. No login, no database.
A three-page portfolio. No backend.
Brochure site for the studio — one page, contact form later.
Landing page only. Static hosting. No CMS.
```

**What Alfred does:** Thin discovery (FEATURE_LIST + constraints + NFR); tokens in F1; skips auth/DB/observability/E2E; demo is the running site.

**Your gates:** *proceed* at kickoff and feature list · *I approve* on the running site

**Avoid:** Treating this as a SaaS kickoff (full architecture pack, auth, platform ops) unless you add those later.

**See also:** [playbook-micro-site.md](./playbook-micro-site.md)

---

### 32. Upgrade Alfred / machine hanging

**Flow:** [C Upgrade](#flow-c--upgrade-alfred) — follow that card. This is not a first-time install (Flow A/B) and not a status report (Flow D).

**When:** You copied a newer portable `alfred/` into an existing project. Install **merges missing keys only** — an old `max_parallel_tasks = 0` is kept and can hang a laptop. Same path if Cursor or the OS hangs / RAM spikes after the update.

**Steps:**

1. Copy the latest portable `alfred/` folder into the project root (replace the old bundle if present).
2. Run `cd alfred && node deploy.mjs`. (Skill-folder-only: from the project root, `node .cursor/skills/alfred/install.mjs --install --prune-bundle`.)
3. Wait a few seconds. `alfred/` should be gone. If it remains, delete it from the **project root**. If `scripts/alfred-build-bundle.mjs` exists in a client repo, delete that file (maker-only leftover).
4. Reload Cursor once, then say **Alfred ready**.
5. If the machine hangs or RAM spikes, say one of the prompts below.
6. *What's next?* / *status?* after that is report-only — Alfred must not edit Fox scripts.

**Sample prompts (say it your way):**

```
System is hanging — can you do the needful
Apply RAM-safe config
Check my Alfred config after upgrade
Machine is hanging after the Alfred update
```

**What Alfred does:**

- Inspects existing `alfred.toml`
- Pins RAM-safe **scheduler** keys only: `laptop_mode=true`, `max_parallel_tasks=1`, Wave/Robin auto-dispatch off
- Does **not** turn off coverage, smoke, converge, or Fox Lock
- After *check … config*, reports hanging risk without writing unless you then ask to fix

**Your gates:** None — this is a config pin. Quality gates stay on; work takes longer wall-clock, not more RAM.

**Avoid:** Expecting install alone to overwrite `max_parallel_tasks = 0`. Do not keep `alfred/` in the project after deploy. Do not edit `scripts/alfred-*` to “fix” status.

**See also:** [INSTALL.md](./INSTALL.md) · [§1 Install](#1-install--alfred-ready) · [§27 Config](#27-config-alfredtoml--environment--mcp)

---

### Cheat sheet

| Phrase | Route |
|--------|-------|
| *I want to build [idea]* (empty repo) | Flow A — Greenfield |
| *existing codebase* / *survey this repo* | Flow B — Brownfield |
| *Alfred ready* | Flow A/B install · Flow C after copying a new `alfred/` |
| *system is hanging* / *apply RAM-safe config* | Flow C · Part 2 §32 |
| *check my Alfred config after upgrade* | Flow C inspect |
| *What's next?* / *status?* | Flow D — report only — no execute, no Fox script edits |
| *Continue* / *Proceed* | Flow D — execute next step |
| *proceed* / *go* | Kickoff · intent lock · CR approve |
| *I approve* | Demo (or bat-signal verify) |
| *commit* | Feature commit gate |
| *bug fixed* / *verified* | Bat-signal/nano commit |
| *wait* | Pause |
| *Fix the bug* / *hotfix* | Bat-signal |
| *Design-only* / *no backend* | Design change — Part 2 §11 |
| *Change entire design* / *reskin* | L3 sweep |
| *Animate* / *subtle motion* | Part 2 §12 |
| *Convert to code* / *convert this image* / *convert to screen* | Part 2 §13 |
| *Match mockup* / *pixel perfect* / *Figma ref* | Part 2 §13 |
| *Make it blue* / *change the color* (after mock convert) | Part 2 §13 |
| *change request* / *CR-* | Part 2 §10 |
| *schema migration* / *backfill* | Part 2 §15 |
| *DATABASE* / *index* / *denormalize* | Data architecture — `engineering-gates.md` §8.4 |
| *rewrite* / *replatform* | Part 2 §14 |
| *spec ready* / *build from spec* | Part 2 §5 |
| *dual-track* / *freeze M1* | Part 2 §16 |
| *Overnight* / *headless* | Part 2 §25 |
| *Production readiness* | Solstice (DevOps engineer) |
| *Platform ops* / *hosting setup* / *cost model* | `playbook-platform-ops.md` — skip for game-native / no deploy |
| *Scaling forecast* / *future infra* / *when Kafka* / *Lambda to EC2* / *when microservices* | refresh `SCALING-FORECAST.md` (`scaling-forecast.md`) — skip when `devops_required: false` |
| *Turn off e2e* | `alfred.toml` |
| *Install CBM* / *codebase memory* / *index this project* | Part 2 §28 |
| *Skip codebase memory* | Part 2 §28 — manifest skip |
| *What calls X?* / *trace auth flow* | CBM when ready — Part 2 §28 |
| *staging UAT* / *formal QA* | Part 2 §29 |
| *i18n* / *multi-locale* / *RTL* | Part 2 §30 |
| *small website* / *landing page* / *brochure* / *portfolio site* | Part 2 §31 |
| *client-facing engagement* | Turns on client-acceptance after demo |
| *client accepted F2* | Client/stakeholder sign-off |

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

## Part 3 — Short reference

Say **reference** in chat for full paths, yaml schema, and Fox commands (`reference.md`, `fox.md`).

### What is Alfred?

Alfred is a Cursor skill that runs discovery → requirements → architecture → build → review → ship. **You talk in plain English.** Alfred routes, writes docs, runs tests, and asks you only at gates.

| Piece | Role |
|-------|------|
| **Alfred** | Butler — routes and executes |
| **Fox** | Silent tech — verify, orient, gates (you never run Fox) |
| **Bat-computer** | Next step + files to read (`alfred-next.mjs`) |
| **Gatekeeper** | Checks yaml matches disk (`alfred-gate.mjs`) |
| **project-status.yml** | Project memory — phase, features, sub-steps |
| **gothamFiles/** | Docs, specs, design, approvals |

### The cast (one line each)

| Name | Role |
|------|------|
| **Bruce** | You — product owner, approves demos |
| **Alfred** | Butler — does the work |
| **Fox** | Verification and orientation |
| **Robins** | Parallel implementers (Task subagents) |
| **Barbara** | Tower stress-test (idea or architecture) |
| **Solstice** | Production readiness audit |
| **Vicki / Harper** | Optional research / PRFAQ |

### The pipeline

```
Kickoff → Discovery → PRDs → Architecture → Cave PASS → Design system (if UI)
    → Feature loop (F1, F2, …) → Done → Production readiness → Platform ops (if hosted) → Post-ship
```

**Fast paths:** bat-signal (bug) · nano (one file) · spec-ready (client spec on disk) · explore (no build) · solution-forge (proposal doc only)

### Feature loop sub-steps

| Step | What happens | You say |
|------|----------------|---------|
| 0 | Reflect-back — confirm intent | *proceed* |
| 1 | OpenAPI / contract | *(Alfred runs)* |
| 2 | Tests (fail first) | *(Alfred runs)* |
| 3 | Backend + observability | *(Alfred runs)* |
| 4 | Frontend + a11y | *(Alfred runs)* |
| 4.5 | Code review | *(Alfred runs)* |
| 5 | Demo | *I approve* |
| 5.05 | QA / UAT (if enabled) | *I approve* on staging |
| 5.1 | Commit checkpoint | *commit* |

### Where files live

| Path | What |
|------|------|
| `alfred.toml` | Project settings (e2e, UAT, patrol, …) |
| `project-status.yml` | Phase, features, sub-step progress |
| `gothamFiles/docs/` | FEATURE_LIST, PRDs, ARCHITECTURE, … |
| `gothamFiles/.gate/` | Orientation, preflight, verify evidence |
| `gothamFiles/.approvals/` | Demo and client approvals |
| `.cursor/skills/alfred/` | Alfred skill (do not edit to pass gates) |
| `scripts/alfred-*.mjs` | Fox / Bat-computer (do not edit — redeploy the bundle) |

### Recovery

| Problem | Say / do |
|---------|----------|
| Alfred seems stuck | `What's next?` |
| Wrong phase | Describe intent again — Alfred re-orients |
| Gate FAIL | Read Alfred's one-line reason; say *why* for detail |
| After Alfred upgrade | Copy latest `alfred/` → `cd alfred && node deploy.mjs` → wait until `alfred/` is gone → reload → `Alfred ready` |
| `alfred/` still there after deploy | Delete it from the project root. Delete `scripts/alfred-build-bundle.mjs` if present (client leftover) |
| Status starts editing Fox scripts | Stop. Reload Cursor. *What's next?* is report-only — redeploy if scripts were changed |
| Machine hanging / RAM spike after upgrade | `System is hanging — can you do the needful` |
| CBM not working | Reload Cursor after install; then `Index this project` |

### More docs

| Topic | File |
|-------|------|
| Day-to-day guide | `HOW-TO-USE.md` |
| First hour | `DAY-1.md` |
| Install | `INSTALL.md` |
| All NL routing | `intents.md` |
| Fox commands | `fox.md` |
| Engineering gates | `engineering-gates.md` |
| Config keys | `templates/alfred.toml.stub` |
| Full reference | `reference.md` |

---

**Start now**

```bash
node deploy.mjs
```

Then in Agent:

```
Alfred, I want to build [idea] for [users] — [stack and constraints if you know them].
```
