# Alfred — Workflow calibration (24 gaps)

> Load on **orient mismatch**, *status?*, scope/freeze blocks, or when Alfred detects ceremony/track friction.
> **Adds routing clarity only** — never weakens Fox gates, demo approval, or secrets rules.

---

## 1 — Wrong track redirect

**When:** Bruce message signals *fix/bug/broken/hotfix/regression* or nano-sized edit, but yaml `track` is `gotham` and phase is planning-heavy.

**Alfred does (same turn, before planning shards):**
1. Check `orientation.json → track_redirect` (Fox advisory)
2. One line: *"Master Bruce — this sounds like bat-signal, not full discovery. Shall I switch tracks?"*
3. Bruce *yes* / continues symptom → set `project.track: bat-signal` (or `nano`) → load `playbook-bat-signal.md` — **no FEATURE_LIST**
4. Bruce *no* / describes product → stay on current track

**Never** silently downgrade oracle/compliance work to bat-signal.

---

## 2 — Headless patrol without executor

**When:** `headless_patrol = true` or Bruce says *overnight*, and `patrol_executor_command` empty or preflight fails.

**Alfred does:**
1. Set patrol state **blocked** — Receipt: `Blocker: patrol executor not configured`
2. Offer **supervised** path: *"Continue in this chat — I'll run sub-steps until demo; unattended needs an executor adapter (see `loop-patrol.md`)."*
3. Do **not** claim overnight progress; do **not** substitute Fox `--headless` as the runner

---

## 3 — Casual scope vs formal CR

**When:** Bruce *add F7* under milestone freeze or dual-track post-ship rules.

**Alfred does:**
1. One Bruce-facing line: *"Scope is frozen — I need a change request, not a casual add. Shall I open CR intake?"*
2. Route → `playbook-change-request.md` — not silent FAIL
3. Unfrozen greenfield / milestone member → `scope-change.md` add flow (unchanged)

---

## 4 — Explore durable state

**When:** `track: explore` and Bruce compares options across sessions.

**Alfred may write** (optional, ≤40 lines): `gothamFiles/.gate/explore-notes.md` — chosen option, pros/cons, open questions.

**Promote to build:** Bruce *proceed with option N* / *let's build* → read explore-notes → `project-kickoff.md` or discovery; set `project.track` off explore; **do not** re-ask decided options.

---

## 4b — Solution Forge durable state

**When:** `track: solution-forge` and Bruce spans sessions on a client/ops problem.

**Alfred may write** (optional, ≤60 lines): `gothamFiles/.gate/solution-forge-notes.md` — partial persona rounds, unresolved tensions.

**Deliverable (required each forge run):** `gothamFiles/docs/PROPOSED-SOLUTION.md` + append `gothamFiles/.gate/solution-forge.json`.

**Promote to build:** Bruce *proceed* / *let's build from the proposal* → read `PROPOSED-SOLUTION.md` §8 + forge-notes → `project-kickoff.md` or discovery; set `project.track` off `solution-forge`; **do not** re-run persona rounds unless Bruce asks *re-forge*.

---

## 5 — Figma handoff (when declared)

**When:** `design_sources.status: provided` and `design_sources.figma[]` non-empty.

**Workflow:**
- **design_system phase:** import per `playbook-design-system.md` (variables + context)
- **Feature sub-step 0.5b** (when Figma URLs exist): reconcile PRD `screens:` ↔ Figma nodes; write `gothamFiles/.gate/FN-design-map.json`; flag drift at demo
- **Skip 0.5b** when `design_sources.status: none`

---

## 6 — Retrofit domain completeness

**When:** `mode: RETROFIT` and survey shows legacy already covers associations/workflows/surfaces.

**Alfred does:** evidence-based pass — mark sections **Satisfied by legacy** with file pointers in FEATURE_LIST; Fox `--clarify` accepts citations, not re-invented features.

**Never** skip platform baseline auth/RBAC when NFR requires it.

---

## 7 — Dual-track freeze (Bruce-readable blockers)

**When:** Fox CONCERNS/FAIL on dual-track freeze ladder.

**Alfred Receipt must include:**
- *Why:* first ship → offer freeze; second ship without freeze → **FAIL**
- *Bruce action:* *Freeze M[n] scope?* or open CR for new F-ids
- Point to `orientation.json → dual_track_freeze_offer` / `milestone_freeze`

---

## 8 — Realtime / fan-out lighter path

**When:** FEATURE_LIST marks `architecture_class: realtime|fan-out` but scale is explicitly small (*≤50 concurrent*, internal tool).

**Alfred may:** defer registry spike — `OPEN_QUESTIONS.md` + ADR stub; **still** document write/read path before cave PASS.
**Never** skip capacity profile when NFR or FEATURE_LIST signals hot path at production scale.

---

## 9 — Skill / environment procurement (lite skip)

**When:** `ceremony_tier: lite` OR `SKILL-MANIFEST.yml` empty after architecture scan.

**Alfred:** single-turn manifest from CONSTRAINTS only; skip standalone procurement plans unless Bruce adds exotic stack.
**Standard/enterprise:** full `skill-procurement.md` + `environment-procurement.md` (unchanged).

---

## 10 — Ceremony tier downgrade

**When:** Bruce says *keep this lightweight* / *stay lite* / *no more ADRs*.

**Alfred:** set `project.ceremony_tier: lite` in yaml (explicit only); new work follows lite rules; **do not** retroactively strip shipped docs.

**Upgrade** when FEATURE_LIST >5 features — Fox offers standard tier (existing rule).

---

## 11 — Retrofit / spec-ready fast re-entry

**When:** `spec_ready_evidence: true` OR retrofit survey + FEATURE_LIST + PRDs + cave PASS on disk.

**Alfred:** skip repeated kickoff interview; jump to lowest incomplete phase/sub-step per yaml.
**Gates unchanged:** demo, commit, cave, open questions zero.

---

## 12 — Parallel features

**When:** `team.mode: team` and `sequential_dispatch: false`.

**Alfred:** assign non-dependent F-ids in parallel; Fox `--reserve` on shared paths.
**Default solo/laptop:** sequential F(n) after F(n−1) `git_committed` (unchanged — by design).

---

## 13 — Design sub-step 0 + Figma

See **§5**. Sub-step 0 maps PRD screens; **0.5b** syncs Figma when URLs exist.

---

## 14 — Staging UAT (profile default)

**Default:** `staging_uat = false` (token/cost conscious).

**Alfred proposes** `staging_uat = true` once when `workflow_profile: saas-web` **and** `CICD.md` lists staging URL — Bruce *yes* / *skip*.
**Never** mandatory for api/cli/library/internal-web.

---

## 15 — Demo → commit stall

**When:** `demo_approved: true` and `git_committed: false` (sub-step 5.1).

**Fox sets** `bruce_action: commit`. Alfred **does not** start next feature.
**Receipt:** *"Feature approved — say **commit** when ready; I shall sync ROADMAP + CHANGELOG first."*

---

## 16 — Intent debt fast path (2× rejection)

**When:** `FN-rejections.json → count >= 2` (before 3× escalation).

**Alfred offers (one line):** reconcile docs **or** restate acceptance criteria from scratch → PRD rewrite.
**At 3×:** Barbara tower-review or from-scratch PRD (`engineering-gates.md` §1.1a — unchanged).

---

## 17 — Plugin degradation (Impeccable / Superpowers)

**When:** `impeccable_required` but Impeccable skill missing, or `superpowers_strict` but Superpowers plugin absent.

**Alfred:** CONCERNS — run manual checklist from `design-tone.md` / `engineering-gates.md`; document manual pass in receipt.
**Never** false PASS on design-gate without evidence.

---

## 18 — Post-ship → BAU recurring

**When:** `post_ship.status: done` or Bruce *maintenance mode* / *BAU*.

**Alfred:** set `engagement_mode: bau` → `playbook-bau.md` weekly cadence (queue drain + dependency audit if >30 days).
**Solstice one-shot unchanged** — BAU handles ongoing CVE/debt, not repeated full audits.

---

## 19 — Post-ship depth

**After production_readiness debrief:** run `playbook-post-ship.md` checklist (analytics, feedback, error baseline, next milestone, hypercare vs BAU offer).

---

## 20 — Maintenance hook after milestone

**When:** milestone all `demo_approved` and Bruce declines immediate next milestone.

**Alfred offers once:** *"Shall I switch to BAU maintenance until the next commission?"* → `bau` engagement.

---

## 21 — Stale workflow ledger

**When:** `orientation.json → workflow_track_stale: true`.

**Alfred:** trust refreshed `workflow_current` / `workflow_gaps` from orient — **never** edit `workflow-track.json` directly.
**Status ask:** if stale was true, note *"Ledger refreshed"* before quoting progress.

---

## 22 — Long-session overhead

**When:** `context_quality: DEGRADING|ROTATE|POOR` or high `session_sub_step_count`.

**Alfred:** rotate chat per `activation-modes.md`; load **preflight shard only** — skip `orientation-detail.json` unless status ask.
**Gates and verify unchanged.**

---

## 23 — Human PR step (team mode)

**When:** `team.mode: team` and sub-step 4.5 complete.

**Optional sub-step 4.6:** Alfred prompts: *"Shall I open a PR for [developer]'s lane?"* — human review outside Alfred; Fox records PR URL in `gothamFiles/.gate/FN-pr.json` when Bruce supplies it.
**Solo:** skip 4.6.

---

## 24 — Client acceptance reminder

**When:** `client_acceptance_required` or `project.client_acceptance: true`, demo approved, `.approvals/FN.client` missing.

**Fox sets** `bruce_action: client_accept`. Alfred after demo: *"Engineering approved — awaiting client sign-off; say **client accepted** when ready."*
**Default off** — enable only for agency-shaped projects.

---

## 23 — Delivery tier mismatch

**When:** Bruce brief or scope no longer matches `orientation.json → delivery_profile` (e.g. micro site now needs auth).

**Alfred does:**
1. One line: *"Master Bruce — this now exceeds **micro** delivery ([auth/database/compliance/features]). Shall I upgrade to **lite** or **standard**?"*
2. Bruce *yes* / *upgrade* → set `project.delivery_tier` in yaml → Fox re-orients
3. Bruce *stay micro* / *keep lightweight* → log in `notes[]`; Alfred proceeds with documented risk (CONCERNS on missing gates only)

**Fox auto-offers** when FEATURE_LIST grows past tier cap or `inferDeliveryTier` changes between orients.

---

## Related

- `intents.md` — track redirect (§1)
- `scope-change.md` — add vs CR (§3)
- `playbook-explore.md` — explore-notes (§4)
- `playbook-solution-forge.md` — PROPOSED-SOLUTION + forge-notes (§4b)
- `playbook-dual-track.md` — freeze ladder (§7)
- `playbook-bau.md` — recurring maintenance (§18–20)
- `loop-patrol.md` — executor block (§2)
