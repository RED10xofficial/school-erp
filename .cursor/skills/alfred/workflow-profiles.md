# Alfred — Workflow profiles (inferred from brief)

> Read at **kickoff**, **discovery**, and **orient**. Fox infers profile from brief + `project.type` + artifacts.
> **Not** a one-size-fits-all pipeline — each profile defines phase chain, baseline features, and checklist items.

---

## Core rule

```
1. Infer profile from Bruce's description (below)
2. State profile + phase chain in kickoff debrief Workflow section
3. After FEATURE_LIST draft → platform baseline pass + **domain completeness passes** (playbook-discovery.md)
4. Fox --clarify scans baseline + domain completeness + spike/integration gaps before PRD
5. When CONSTRAINTS exist → Fox writes skill-procurement-plan.md (see skill-procurement.md)
6. When skill manifest approved → Fox writes environment-procurement-plan.md (see environment-procurement.md)
7. orientation.json → `workflow_checklist_summary` / `workflow_pending_required` every turn (full `workflow_checklist[]` lives in `orientation-detail.json` — load only for status asks)
```

Bruce never picks a profile. Alfred infers and proposes; Bruce confirms on *proceed* or answers clarify gaps.

---

## Profiles

| Profile | Signals | Phase chain | design_system |
|---------|---------|-------------|---------------|
| **micro-web** | landing page, brochure, portfolio, marketing site, static, no auth/db | discovery → prd → architecture → feature_loop | skip (tokens in F1) |
| **saas-web** | SaaS, roles, admin, signup, dashboard, multi-user web | discovery → prd → architecture → **design_system** → feature_loop | **required** (or explicit skip) |
| **internal-web** | internal tool, employees, intranet | same | optional (tokens from existing brand OK) |
| **web-app** | generic web-app, users, UI | same as saas-web | required for public UI |
| **api** | API-only, REST, GraphQL, backend service | discovery → prd → architecture → feature_loop | skip |
| **cli** | CLI, terminal, command-line | discovery → prd → architecture → feature_loop | skip |
| **library** | npm package, SDK, library | discovery → prd → architecture → feature_loop | skip |
| **mobile** | iOS, Android, React Native, Expo | discovery → prd → architecture → **design_system** → feature_loop | required |
| **flutter** | Flutter / Dart mobile | Same chain as mobile — declare `stack: flutter` in CONSTRAINTS; Fox `--smoke` requires device/simulator screenshot; no dedicated shard — follow `playbook-i18n.md` when multi-locale |
| **desktop** | Electron, Tauri, Wails, native desktop | discovery → prd → architecture → **design_system** → feature_loop | required |
| **data-platform** | ETL/ELT, warehouse, lakehouse, dbt, Airflow, pipelines | discovery → prd → architecture → feature_loop | skip |
| **integration** | webhooks, vendor API wrap, iPaaS, connector, event bus | discovery → prd → architecture → feature_loop | skip |
| **game-native** | Unity, Unreal, Godot, offline/mobile game, no live backend/hosting | discovery → prd → architecture → feature_loop | required (in-game UI) |

Set `project.workflow_profile` in `project-status.yml` when discovery completes.

---

## DevOps requirement (orthogonal to profile)

Fox sets `project.devops_required` when discovery completes. Full rules: **`platform-ops.md`**.

| Profile | Default `devops_required` |
|---------|---------------------------|
| saas-web, web-app, internal-web, api, mobile-backend, data-platform, integration | **true** |
| mobile, desktop | **true** if backend/hosting/deploy; **false** if client-only / store build only |
| **game-native** | **false** (no cloud ops — build/store pipeline in README, not PLATFORM-OPS) |
| cli, library | **false** unless brief states deploy/hosting |

When **false:** skip `COST-MODEL.md`, `PLATFORM-OPS.md`, cloud MCP rows, Solstice Phase 4 hosting, and `platform_ops` phase. Still write README build/run instructions.

---

## Ceremony tier (scale, independent of profile)

Profile picks the phase **chain** (what kind of thing you're building). Tier picks the **depth** within that chain (how much ceremony a project of this size needs) — the two are orthogonal. Fox infers tier from FEATURE_LIST size right after the platform baseline pass, and re-checks it at every milestone boundary since scope grows.

| Tier | Signal | What shrinks |
|------|--------|--------------|
| **lite** | ≤5 features in FEATURE_LIST, single developer, no `oracle`/compliance signal | Architecture docs merge into one `ARCHITECTURE.md` pass (no separate DATABASE/CICD/OBSERVABILITY files unless NFR needs them); skip standalone ADRs — inline rationale in ARCHITECTURE.md; cave inspection runs once, not per-milestone |
| **standard** | 6–20 features, or any team size 2+ | Full phase chain as documented elsewhere in this skill — this is the default depth everything else assumes |
| **enterprise** | 20+ features, `oracle` track, or Bruce signals a large engagement | Adds: `--planning-brief` offer (see `fox.md`), mandatory architecture blast-radius review before every milestone (not just once), cross-team conflict zones (`team.md`) even at 1 developer if multiple workstreams are declared |

**De-escalation:** if a `lite` project's FEATURE_LIST grows past 5 features mid-build (scope-change added F6+), Fox flags it at next orient: *"This project has grown past lite scope — I recommend the standard ceremony from here: per-file architecture docs and ADRs for new decisions. Shall I upgrade the tier?"* Existing shipped features are not retroactively re-documented; only new work follows the upgraded tier.

**Escalation is never silent** the other direction either — Alfred does not downgrade `standard` to `lite` on its own even if a milestone shipped small; Bruce must say so explicitly (*"keep this lightweight going forward"*) → set `ceremony_tier: lite` (`workflow-calibration.md` §10).

**Staging UAT proposal:** when profile is `saas-web` and `CICD.md` lists a staging URL, Alfred offers once to set `staging_uat = true` in `alfred.toml` — default remains **false** (`workflow-calibration.md` §14).

Set `project.ceremony_tier` in `project-status.yml`. Gatekeeper reads it to decide whether missing per-file docs (DATABASE.md, CICD.md as separate files) are a FAIL (`standard`/`enterprise`) or expected-absent (`lite`).

---

## Platform baseline features (propose — do not silently omit)

When profile **requires auth** and NFR authentication is not `none`, FEATURE_LIST **must** include a buildable auth feature **or** `OUT_OF_SCOPE.md` must document deferral with rationale.

| Profile | Baseline features Alfred proposes if missing from Bruce's list |
|---------|---------------------------------------------------------------|
| **saas-web** | F2-auth: login, logout, forgot password, session; F2-auth+: RBAC if roles/admin stated |
| **internal-web** | F2-auth: login or SSO; RBAC if multiple roles |
| **web-app** | F2-auth if users/account implied |
| **api** | F2-auth: JWT/API key auth if clients/users implied |
| **mobile** | F2-auth: login, logout, forgot password |
| **desktop** | F2-auth if accounts/SSO implied |
| **data-platform** | F2-pipeline idempotent ingest + schema contracts; F2-quality row counts/checksums/freshness; auth if PII/RBAC |
| **cli** / **library** | none unless brief states auth |
| **integration** | F2-auth: API key/OAuth client credentials if vendor requires; webhook signature verify feature if inbound events |

**F1 stays foundation/scaffold only** — auth is never folded into F1 (`standing-orders.md`).

**Integration baseline (propose if missing):** inbound webhook receiver + signature verify; outbound client with retry/idempotency keys; contract tests against vendor sandbox; dead-letter / failure queue note in OBSERVABILITY.

**Hot-path baseline (propose when FEATURE_LIST matches live/chat/broadcast/commentary):** mark `architecture_class: realtime` or `fan-out` in FEATURE_LIST ## Feature architecture signals; fill NFR ## Capacity profile; require Feature architecture registry before cave PASS.

---

## Platform baseline pass (discovery — after FEATURE_LIST draft)

Alfred runs this **before** marking discovery done:

1. Infer `workflow_profile` from brief + CONSTRAINTS + NFR + FEATURE_LIST
2. Compare FEATURE_LIST to profile baseline (table above)
3. For each missing baseline item:
   - **Propose** as F-id in FEATURE_LIST **or**
   - Add to `OPEN_QUESTIONS.md` with *"Confirm: include F2-auth (login, forgot password)?"*
4. If roles/admin/permissions in brief but no RBAC feature → flag gap
5. Record `project.workflow_profile` in yaml
6. Write `gothamFiles/.gate/workflow-checklist.md` (Fox refreshes on orient)

**Never** translate Bruce's list literally without baseline pass — *"different role users"* implies auth + RBAC.

**Domain completeness (every domain):** after the platform baseline, Alfred must write triggered FEATURE_LIST sections — associations, workflows, entity surfaces, role actions, reporting/analytics — or explicit `None`/`Deferred`. Profile baselines beyond auth (data-platform ingest/quality, integration webhook/retry) are hard gaps. Full protocol: `playbook-discovery.md`.

---

## Workflow checklist (Fox-maintained)

Fox writes `gothamFiles/.gate/workflow-checklist.md` and exposes `workflow_checklist_summary` / `workflow_pending_required` in hot `orientation.json` (full `workflow_checklist[]` in `orientation-detail.json`).

Alfred uses it to:
- Know what is done vs pending **for this profile**
- Not advance to feature_loop until profile-required phases complete
- Recap to Bruce on *status?* / *where were we?*

Checklist sections mirror phases; items marked `[x]` when yaml/disk evidence exists.

---

## Kickoff debrief — Workflow section (add one line)

After phase chain, add:

*"Profile: **[saas-web]** — I'll propose auth (login, forgot password) and RBAC if your roles need it; design_system before we scaffold UI."*

Adjust per inferred profile. API-only: *"Profile: **api** — no design_system; auth as API feature if clients need tokens."*

---

## Tower review (idea mode) — extra lens

Barbara checks: *Platform features implied but unstated?* (auth, onboarding, password reset, admin/RBAC, billing if SaaS)

---

## Related

- `playbook-discovery.md` — Option E + baseline pass
- `fox.md` — `--clarify` baseline scan
- `adaptive-interview.md` — gap scan (not a topic checklist; baseline pass is separate)
