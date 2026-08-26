# Alfred — Engagement modes (Axis C)

> Orthogonal to **track** (explore / **solution-forge** / bat-signal / gotham / oracle) and **workflow_profile** (saas-web / api / …).
> Fox stores `project.engagement_mode` in `project-status.yml` and `orientation.json → engagement_mode`.
> Bruce never picks from a menu — Alfred infers from language + estate, then states it once.

---

## Modes

| Mode | Signals | Intake playbook | Default track |
|------|---------|-----------------|---------------|
| **greenfield** | New product, empty or scaffold-only repo | `playbook-discovery.md` | gotham → gotham-lite when eligible |
| **retrofit** | Code exists, no FEATURE_LIST | `playbook-retrofit.md` | gotham after survey |
| **hybrid** | New surface wrapping legacy APIs/DB | `playbook-retrofit.md` § Hybrid + discovery | gotham |
| **cr** | Change request, change order, SOW delta | `playbook-change-request.md` | gotham-lite or bat-signal by size |
| **dual-track** | Requirements still moving while building | `playbook-dual-track.md` | gotham (freeze per milestone) |
| **migrate** | Schema/data migration is the work | `playbook-migration.md` | gotham-lite |
| **rewrite** | Replatform / strangler rewrite / replace monolith | `playbook-replatform.md` | gotham |
| **bau** | Maintenance, LTS, triage queue | `playbook-bau.md` | nano / bat-signal / escalate |
| **hypercare** | Go-live warranty / first 30 days | `playbook-hypercare.md` | bat-signal / nano |
| **incident** | Production SEV / outage | `playbook-incident.md` | bat-signal (feature_loop frozen) |
| **spec-ready** | Client spec/SOW/PRD on disk — skip discovery interview | `playbook-spec-ready.md` | gotham-lite when eligible |
| **prototype** | Timeboxed PoC, may discard | `playbook-prototype.md` | explore → promote to gotham |

---

## Infer (Alfred — every kickoff / scope pivot)

1. Explicit yaml `project.engagement_mode` wins.
2. Else Fox `detectEngagementMode()` (first match):
   - *SEV* / *outage* / *incident* → `incident`
   - *change request* / *CR-* / *change order* / *SOW* → `cr`
   - *schema/data migration* / *backfill* → `migrate`
   - *rewrite* / *replatform* / *replace the monolith* / *strangler rewrite* → `rewrite`
   - *wrap legacy* / *new app on old API* / *strangler front* → `hybrid`
   - *hypercare* / *warranty* / *go-live support* / *first 30 days* → `hypercare`
   - *prototype* / *PoC* / *throwaway* → `prototype`
   - *maintenance* / *BAU* / *LTS* / *triage* → `bau`
   - *spec ready* / *spec supplied* / *build from spec* / *PRD attached* → `spec-ready` (only when disk evidence passes; else greenfield + `spec_ready_intent`)
   - *brownfield* / *existing codebase* / *retrofit* → `retrofit`
   - *dual-track* / *requirements still changing* / *goalposts moving* / *scope keeps changing* / *client keeps changing* / *MVP isn't locked* / *build while discovering* → `dual-track`
   - `mode: RETROFIT` → `retrofit`
   - Else → `greenfield`
3. State once: *Engagement: **cr** — change-request intake.*
4. **Ambiguity:** when `orientation.json → engagement_inference.needs_confirm` (e.g. rewrite vs hybrid, *modernize*), Alfred states the candidates once and waits — Bruce *proceed* / *engagement is hybrid* → set `project.engagement_mode` + `engagement_confirmed: true`. Do not invent a silent pick.

---

## Dual-track

Full intake: **`playbook-dual-track.md`**. Fox summary:

1. Feature_loop may run while discovery backlog lives in `PROPOSED.md` + `OPEN_QUESTIONS.md`.
2. Tag backlog-only questions `[discovery-backlog]` — Fox **ignores only those** on feature_loop.
3. **After first `demo_approved`:** `dual_track_freeze_offer: true` → CONCERNS until freeze. Alfred: *"Freeze M[N] scope?"*
4. **After second `demo_approved` without freeze:** Fox **FAIL** until `milestones[].frozen: true`.
5. Unlisted new F-ids (in `features[]` but on no milestone) after first ship → CR required even before freeze.
6. \>8 `[discovery-backlog]` items → CONCERNS (budget).
7. Discovery turn cap applies only while `current_phase: discovery`.

---

## Hybrid

1. Survey legacy boundary (retrofit STEP 1) → write `gothamFiles/docs/LEGACY-BOUNDARY.md` **or** `PROJECT-CONTEXT.md` § Legacy boundary (Fox FAIL without it on architecture/feature_loop).
2. F1 scaffolds the **new** surface only.
3. Contract tests against legacy APIs before dependents.
4. Rejoin FEATURE_LIST → PRD → arch → cave for the new surface.

---

## Freeze → CR (Fox)

| Orientation field | Meaning |
|-------------------|---------|
| `milestone_freeze.active` | Any `milestones[].frozen: true` |
| `milestone_freeze.allowed_features` | In-flight F-ids on frozen milestones (may finish) |
| `current_cr` / `cr_approved` | Active CR packet + Bruce proceed file |

New F-id under freeze (not on frozen list, not on an unfrozen milestone) → Alfred opens CR (`Fox --cr-init`); Bruce *proceed* → `Fox --cr-approve`.

---

## Product boundary (will not become modes)

Alfred is a **product engineering loop**, not a PMO or commercial OS. Stay out unless Bruce explicitly expands scope later:

- RFP / pre-sales consulting / staff augmentation
- Fixed-bid vs T&M commercial control (CR estimate stays S/M/L)
- SAFe / release trains / multi-vendor RACI
- ML-research / IoT-embedded specialty profiles (use closest profile + CONSTRAINTS; desktop + data-platform are first-class)
- Design-only brand engagements with no build (use `design_system` phase or decline)

---

## Fox / LEAN

| Field | Where |
|-------|--------|
| `project.engagement_mode` | `project-status.yml` |
| `project.engagement_confirmed` | yaml — set after ambiguity confirm |
| `engagement_mode` | `orientation.json` |
| `engagement_inference` | orientation — matches / ambiguous / needs_confirm |
| `dual_track_freeze_offer` | orientation — true after first demo_approved without freeze |
| `incident_prior_engagement` | orientation — restore target after SEV |
| `blocking_open_questions_count` | orientation — dual-track aware |
| `milestone_freeze` | orientation |
| Intake shard | `preflight.json → playbook` via `playbookShard` |

### Fox teeth (non-greenfield)

| Mode | Hard evidence |
|------|----------------|
| **migrate** | inventory+plan docs; `.gate/MN-dry-run.json` + `MN-rollback-drill.json` before demo |
| **rewrite** | `REPLATFORM.md`; `.gate/FN-parity.json` or PRD Fixture/Compare before demo |
| **hybrid** | LEGACY-BOUNDARY (or § Legacy boundary) |
| **prototype** | Fox Lock denies product paths until *promote*; edits under `prototype_path` (default `prototypes/`) |
| **incident** | `prior_engagement` CONCERNS; SEV1–2 postmortem FAIL if >48h after `resolved_at` |
| **dual-track** | freeze CONCERNS after 1st demo_approved; **FAIL** after 2nd without freeze; unlisted post-ship F-ids need CR; backlog budget CONCERNS at \>8 |
| **client acceptance** (opt-in) | when `project.client_acceptance: true` or `client_acceptance_required = true` — CONCERNS until `.approvals/FN.client` after demo |

---

## Related

- `intents.md` — language → engagement
- `scope-change.md` — casual pivots; formal CRs → `playbook-change-request.md`
- `playbook-dual-track.md` — dual-track intake
- `playbook-index.md` — shard map
