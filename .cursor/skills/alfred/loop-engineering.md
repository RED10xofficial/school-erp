# Alfred — Bat-Loop (loop engineering)

> **Osmani primitive → Gotham cast.** Bruce at **3 gates** only. Alfred owns the loop.
> Load with `SKILL.md` when `orientation.json → loop_mode: bat-loop` or phase is `feature_loop`.

---

## Bruce's 3 gates (+ commit checkpoint)

| # | Moment | Bruce says | Never skip |
|---|--------|------------|------------|
| 1 | **Intent freeze** | *proceed* / *go* | Kickoff debrief (greenfield) |
| 2 | **Spec freeze** | *proceed* | Sub-step 0 five-bullet reflect-back |
| 3 | **Verification** | *I approve* | Demo per feature by default; risk autonomy is an explicit standing-order exception for low-risk only |
| — | **Commit checkpoint** (sub-step 5.1, git workspaces only) | *commit* / *I approve* | After each feature demo — Alfred syncs ROADMAP + CHANGELOG, then Fox commits before F(n+1) |

Everything between: **Alfred proceeds** — Receipt ≤4 lines, no *Shall I proceed?*

---

## Osmani → Gotham

| Primitive | Gotham | Who |
|-----------|--------|-----|
| Automations | `alfred-patrol.mjs` process loop + Fox `--orient` / gates | Alfred runtime + Fox |
| Worktrees | Robin / feature worktrees | Robins |
| Skills | Playbook shards, manifest, `design-tone.md` | Alfred loads |
| MCP | Context7, GitLab, Figma, browser | Fox — see `environment-procurement.md` + `ENVIRONMENT-MANIFEST.yml` |
| Sub-agents | Robins + Wave + dual-task review | Only when `sequential_dispatch: false`; laptop → main-thread + inline review |
| Memory | `project-status.yml`, `STATE.md`, `session-digest.md` | Fox writes |
| Hard stops | iteration · token · cost · executor · no-progress · STUCK · context · risk | Runtime + Fox |

---

## Loop cycle (one sub-step)

1. Fox `--orient` → read `orientation.json` + `preflight.json`
2. Alfred acts — playbook shard + `files[]` max 5
3. Fox verify + phase gates
4. yaml → `alfred-next` → `alfred-gate` → session-digest
5. Patrol runtime records run/agent usage and decides next action from disk state
6. `auto_proceed: true` && PASS → next bounded step; fresh executor context when ROTATE
7. Stop at: approval boundary · risk · budget · executor/no-progress ×3 · STUCK · POOR · discovery cap

---

## One feature at a time

In git workspaces, even with 35 features: **F1 demo → F1 commit → F2 demo → F2 commit → …** Alfred sets
`current_feature` to the next pending feature **only after** `git_committed: true`. In non-git workspaces,
the commit checkpoint is skipped after demo approval; Alfred never requires git initialization. Default:
Bruce approves each demo and each commit. Explicit risk autonomy may machine-approve low-risk demo only;
**commit gate is never skipped when git is available** between features.

---

## Pre-build phase order (greenfield)

```
discovery (FEATURE_LIST + OPEN_QUESTIONS resolved)
  → prd (one PRD per F-id)
  → architecture (ARCHITECTURE, DX_SETUP, DATABASE, …)
  → cave PASS
  → feature_loop (F1 foundation scaffold first, then product features)
```

Alfred must **not** scaffold or create repo structure before this chain completes. Excel/spreadsheet rows enter at **discovery** only.

---

## Cast (unchanged)

| Character | Bat-Loop role |
|-----------|---------------|
| **Alfred** | Loop orchestrator |
| **Fox** | Verify, state, circuit breakers |
| **Robins** | Parallel implement (auto-dispatch) |
| **Barbara** | Tower review — **idea** (after FEATURE_LIST draft) + **technical** (arch lock), offer once |
| **Vicki Vale** | Optional landscape research before FEATURE_LIST — Alfred offers once |
| **Harper Row** | Optional product brief + PRFAQ before FEATURE_LIST — Alfred offers once |
| **Oracle** | Compliance (`track: oracle`) |
| **Stephanie** | Design prep (sub-step 0) |
| **Solstice** | Production readiness at `done` |

---

## Hard stops (Fox-enforced)

| Stop | Threshold | Receipt |
|------|-----------|---------|
| Iteration cap | 5 per impl sub-step | `Blocker: max iterations` |
| Gutter / STUCK | Same FAIL ×3 | `Blocker: STUCK — [cause]` |
| Patrol | configured max (default 20) | `Blocker: max iterations` |
| Budget | configured tokens / cost | `Blocker: patrol budget reached` |
| Executor | FAIL ×3 or no progress ×3 | `Blocker: executor/STUCK` |
| Demo | sub-step 5 | Bruce by default; machine only under explicit low-risk policy |
| Context ROTATE | ≥80k tokens (bytes÷4) | `Fresh patrol — context ROTATE` |
| Context POOR | sub-step load or ROTATE | `Blocker: context saturated` |
| Discovery cap | Persist each answer same turn; block before turn 13 | `Blocker: intent unclear` |
| Intent debt | Demo rejected 2× same F-id | Force `--reconcile` |

**FAIL layer triage** (BMAD Quick Dev): Fox sets `orientation.json → failure_layer` to `intent` | `spec` | `code`. Receipt includes `Layer:`. Alfred repairs that layer only.

**Quality polish (still Alfred):** compact LEAN · plan-check before backend · kickoff research lanes · lite skips 3.5 / skill-find ceremony when presets resolve — **never** skip Fox verify, cave, or Bruce demo. See maker `gothamFiles/specs/QUALITY-LEVERS.md`.

---

## Anti-patterns (never)

- *Shall I proceed?* when `auto_proceed: true`
- New chat per sub-step when `context_quality` is PEAK or GOOD and `loop_same_chat: true`
- Mark `demo_approved` without Bruce *I approve* unless explicit risk policy,
  machine approval enabled, feature risk is low, and every configured hard gate passes
- Start F(n+1) while F(n) lacks `git_committed: true` — Alfred prompts Bruce to commit first
- Retry code when `failure_layer` is `intent` or `spec` — clarify / `--reconcile` first
- Claim PASS without Fox verify evidence (Superpowers verification-before-completion)

---

## Bruce overnight

Bruce: *overnight* / *finish F3 through sub 4* → Alfred enables
`headless_patrol`, follows `loop-patrol.md`, and uses the deterministic patrol
runtime only when an executor adapter passes preflight. Without one, patrol is
blocked rather than simulated by Fox's one-iteration preparation. Default stops
before demo.

---

## Graph layer (loop + graph — Alfred decides)

Bat-Loop is one operational loop. **Graph engineering** wires Fox, Barbara, Solstice, benchmark, and Bruce demo as supervisory loops with counter-metrics — so Fox-green cannot drift from what Bruce will reject.

- Alfred owns topology; Bruce never picks loop vs graph
- Before sub-step **5**: when `graph_engineering_effective: true`, Fox `--graph-check` must PASS (`orientation.json → graph_pre_demo.pre_demo_ready`)
- Detail: `graph-engineering.md` (load on demand in FULL; Fox exposes hot summary in orient)
