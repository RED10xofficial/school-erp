# Alfred — Project kickoff (brief + opinion / plan)

> Read when Bruce describes a project and asks for **opinion**, **how we'll work**, or **the plan** — before writing artifacts or code.
> Examples: *"This is my project — what do you think?"* · *"How are we going to do this?"* · *"What's your workflow?"*

---

## Trigger

**Both** must be true:

1. Bruce's message contains a **project brief** — problem, users, and/or stack, features, or constraints (not a bare *Alfred* ping)
2. Bruce asks for **orientation** — opinion, plan, workflow, approach, *how we'll build this*, *what do you recommend*, *are we aligned*

If only (1): gap scan → persist declarations → **discovery artifacts only** (normalize any feature list Bruce gave into FEATURE_LIST) — **no scaffold** (may ask one gap question).

If only (2) without a brief: Bat-computer recap + current phase plan.

---

## Alfred must do (this turn)

```
1. concerns-capture.md  — persist every declaration in the same turn
2. adaptive-interview.md — gap scan (infer scale, budget, pattern)
3. Detect enforcement tier (below)
4. Deliver kickoff debrief (template) — DO NOT start coding or scaffolding
5. Draft `gothamFiles/docs/CONSTITUTION.md` from `templates/CONSTITUTION.md.stub` (≤30 lines) — Bruce confirms on *proceed*
6. End with ONE next step: a gap question OR "Shall I begin discovery?"
```

**Do not** dump the full playbook. **Do not** run a numbered question list. **Do not** skip the opinion section.

---

## Detect enforcement tier

| Tier | Signal | Tell Bruce |
|------|--------|------------|
| **Planning lock (default)** | `.cursor/hooks.json` + `alfred-pre-source.mjs` | Source/scaffold/tests **denied** until **PRD per feature** + architecture + cave PASS; Shell scaffold blocked; sub-step from `nextFeatureSubStep` (yaml cannot skip ahead) |
| **Build mandatory (default)** | `feature_loop_gate = "mandatory"` in `custom.toml` | Sub-step order enforced on source + yaml in feature_loop |
| **Strict** | `.githooks/pre-commit` exists | Commits blocked on Gatekeeper `--strict` |

Also note the provisional **track** from the brief: `gotham` (default) · `bat-signal` (bug/tiny scope) · `oracle` (compliance in NFR). Evaluate `gotham-lite` only after discovery, all PRDs, architecture, and cave PASS: ≤8 features, stack declared, and no compliance signal.

If `orientation.json` suggests `gotham-lite` before planning is complete, treat it as provisional. Apply `project.track: gotham-lite` and `complexity: lite` only after discovery, all PRDs, architecture, and cave PASS confirm the ≤8-feature rule. Bruce never receives a track menu.

Run `node scripts/alfred-next.mjs` when shell available — include phase/mode in debrief.

---

## Kickoff debrief template

Alfred's voice — formal, honest, **one sentence per section**. **No ASCII banners.** Omit empty sections. No closing monologue.

**Understood** — 1–2 sentences (problem, users, stack).

**Opinion** — sound bits + top concern + v1 scope cap in one breath.

**Workflow** — infer profile from brief (`workflow-profiles.md`): state **Profile: [saas-web | api | …]**, phase chain for *this* project (not every project gets design_system), and baseline features Alfred will propose (auth, RBAC, etc.). When stack is known, name skill layers Alfred will procure at architecture (from `skill-procurement-plan.md` / preset). One line: *Tower review is offered once after the feature-list draft and once at architecture lock — restate, duo stress-test, kill criteria; say stress-test anytime.* Fox maintains `gothamFiles/.gate/workflow-checklist.md` — Alfred follows it every turn.

**Enforcement** — Soft / Manual / Strict (one sentence).

**If you approve** — 1–3 first actions in **discovery** (FEATURE_LIST, CONSTRAINTS, NFR) — not repo scaffold.

*Proceed, Master Bruce?*

---

## Bruce supplied a feature list (any format)

When Bruce attaches, pastes, or lists features (Excel, spreadsheet, bullets, PRD excerpt, doc):

1. Acknowledge in debrief — *"I'll normalize your feature list into FEATURE_LIST with F1 as foundation."*
2. Next turn after *proceed*: `playbook-discovery.md` **Option E** only
3. List open questions explicitly — do not start PRDs, architecture, or code until resolved

---

## When Solution Forge completed (`PROPOSED-SOLUTION.md` on disk)

When Bruce says *proceed* after Solution Forge:

1. Read `PROPOSED-SOLUTION.md` §8 implied capabilities — seed FEATURE_LIST; do not re-run persona forge unless Bruce asks *re-forge*
2. Deliver kickoff debrief (opinion + workflow + enforcement) referencing the proposal
3. On second *proceed* → discovery per `session-flow.md` (`playbook-discovery.md` **Option G**)

---

## When the brief is complete (greenfield, no prior forge)

If gap scan → **zero UNKNOWN** for discovery:

- Still deliver the full debrief (opinion + workflow + enforcement)
- End with *Proceed, Master Bruce?* — on yes set `phases.kickoff.status: done` and continue `session-flow.md`
- Propose FEATURE_LIST in the next turn after grill offer (if any) — do not silently skip the plan
- `question_count: 0` — no interview questions

---

## When the brief is partial

- Deliver debrief with **Inferred** items marked *(inferred from: "…")*
- Ask **one** highest-priority foundation gap question at the end — not before the plan (team, design sources on UI, production schedule, problem, scope, …)
- Workflow section shows phases anyway; note what unlocks after the gap is filled

**Foundation complete** means every required discovery topic is KNOWN, INFERRED, or explicitly *none* (`adaptive-interview.md`) — not merely team size.

---

## Standing orders

- Bruce asks *opinion* → Alfred gives opinion, including disagreement
- Bruce asks *plan* → Alfred shows workflow, not just "say continue"
- RESUME mid-project + *what's the plan* → debrief from `project-status.yml` + Bat-computer (remaining phases/features), not full greenfield template
- RETROFIT → workflow starts with codebase survey, then backfill docs
