# Alfred — Graph engineering (Bat-Loop control layer)

> **Loop engineering** runs one feedback cycle. **Graph engineering** wires many loops so they watch, constrain, and correct one another — Bruce never chooses; Alfred owns topology silently.
> Load when `orientation.json → graph_engineering: true` (opt-in; default false) and phase is `feature_loop` or pre-demo.

---

## Bruce's role (product owner)

Bruce describes intent, approves demos, rejects with feedback. Alfred decides loop **and** graph. Bruce does not pick modes, metrics, or topology.

---

## Per-feature routing (`topology: loop | graph`)

`alfred.toml → graph_engineering = true` means graph is **allowed**, not mandatory on every F-id.

Fox stamps `topology` on each feature in `project-status.yml` (Alfred owns this — Bruce never picks):

| Orient field | Meaning |
|--------------|---------|
| `feature_topology` | `loop` or `graph` for current F-id |
| `graph_engineering_effective` | `true` only when global graph on **and** topology is `graph` |
| `graph_topology_reasons` | Why Alfred chose this route |
| `graph_repair_steps` | Ordered fix list when pre-demo graph FAILs |

**Route to `graph`** when any signal matches: `risk: medium|high` · `architecture_class: realtime|fan-out` · prior demo rejection · multi-domain PRD (auth + schema + API) · explicit `topology: graph`.

**Route to `loop`** (graph-check skipped — Bat-Loop gates only): `risk: low` + crud · `track: gotham-lite|bat-signal` · explicit `topology: loop`.

Loop features avoid extra token cost and pre-demo graph soft-locks. Graph features get full counter-metrics at sub-steps 4.5/5.

---

## Two graphs

| Graph | What it tracks | Alfred artifact |
|-------|----------------|-----------------|
| **Work** | tool/skill → artifact → gate → sub-step | `session-digest.md`, `FN-*.json` gate files, yaml |
| **Improvement** | operational · quality · governance · audit loops | Fox `--graph-check`, `orientation.json → graph_health` |
| **Org** | who owns which paths / mandates | `gothamFiles/.gate/org-graph.yml` (defaults in code; stub in templates) |

---

## Correlation IDs (every node)

Every Wave/Robin dispatch, gate artifact, and telemetry row carries:

| Field | Meaning |
|-------|---------|
| `graph_id` | Feature id (or `project`) |
| `run_id` | Patrol session — stable until feature changes (`session-state.json`) |
| `node_id` | Task id / Robin / gate name |
| `node_kind` | `agent` · `deterministic` · `router` · `join` · `human` |

Orient exposes `graph_id`, `graph_run_id`, `org_graph_source`. Digest **## Graph** prints the spine.

---

## Spawn policy

| Rule | Behavior |
|------|----------|
| Robins / wave agents | `may_spawn_agents: false` — no nested Robins/Tasks |
| Orchestrator (Alfred/Fox) | May spawn one level of agents |
| Inherit | `file_locks`, SoT, `graph_id`, `run_id`, org owns |
| Timeout | `sequential_fallback` — mark timeout, continue main loop |
| Cancel | Abandon deliverable; never touch yaml flags |

---

## Per-node token budget

`custom.toml → graph_node_token_budget` (default **80000**, `0` = off). Soft cap: telemetry sets `budget_warning` when a node exceeds it; orient summary lists `over_budget[]`. Receipt may note budget pressure — does not hard-fail the gate.

---

## Org-graph ownership

Default mandates: Dick (api), Jason (security/CI), Tim (spikes/ADR), Damian (web), Stephanie (design), Fox (`.gate/`), Bruce (human approve).

- Soft: file_locks outside `owns[]` → warnings on robin payloads
- Strict: `graph_org_strict = true` → block dispatch (`blocked: true`)
- Override: copy `templates/org-graph.yml.stub` → `gothamFiles/.gate/org-graph.yml`

---

## Loop registry (Gotham cast)

| Loop | Cadence | Optimizes | Counter-metric | Anchor (frozen) |
|------|---------|-----------|----------------|-----------------|
| **Operational** (patrol) | sub-step | throughput, auto_proceed | spot-verify FAIL, STUCK | hard stops in runtime |
| **Quality** (Fox gates) | sub-step | gate PASS | demo rejection count, AC gaps | PRD ACs, TRACEABILITY |
| **Governance** (intent) | feature | spec alignment | intent debt (2× reject) | Bruce *I approve* |
| **Audit** (Solstice/benchmark) | milestone/done | ship readiness | benchmark adversarial suite | held-out eval — never tunable |

**Veto order:** anchor > governance > quality > operational. Fast loops escalate; they do not override Bruce demo or frozen specs.

---

## Fan-out / fan-in (wave + Robins)

When `orientation.json → sequential_dispatch: true` (laptop / `max_parallel_tasks=1`), **skip fan-out** — graph checks and anchors still run; work stays main-thread sequential. Concurrency is capped; **dual_task reviewers and fresh Task isolation are deferred** (inline multi-persona review + `FN-review.json` required).

| Pattern | Alfred |
|---------|--------|
| **Fan-out** | Wave `dispatches[]` or Robin Task dispatch (`node_kind: agent`) — off when sequential |
| **Router** | Wave payload groups ownership waves (`node_kind: router`) |
| **Barrier** | Fox `--wave-barrier` after all tasks pass — dedupe outputs (`node_kind: join`) |
| **Robin barrier** | Fox `--robin-barrier` after dual reviewer PASS + worktree merge |
| **Diamond** | Backend Robin + frontend Robin → dual reviewer barrier → merge |
| **Node contract** | `FN-tasks.json` — each task has `inputs[]`, `outputs[]`, `done_when` |
| **Model tier** | `fast` (explore/spike) · `code` (impl) · `reasoning` (review) on dispatch payloads |
| **Node telemetry** | `graph-nodes.jsonl` + `orientation.json → graph_node_telemetry` (schema 2 + budget flags) |

After all tasks pass: Fox `--wave-barrier` runs automatically from the last `--tasks --pass` (join/dedupe) — even under sequential; no separate `--wave` ceremony required.

---

## Pre-demo graph check (reduce Bruce rejections)

Before sub-step **5** demo, Fox runs `--graph-check`. Alfred **must not** invite Bruce to review until `graph_pre_demo.pre_demo_ready: true`.

| Check | Blocks demo when |
|-------|------------------|
| SoT reconcile | Prior rejection + `docs_reconciled` false |
| Intent debt | 2+ rejections **and** SoT not reconciled (clears after `--docs-reconciled`) |
| AC coverage | plan-check uncovered ACs (**pre-demo only**) |
| Gate coherence | converge FAIL/missing; design-gate only when web-app + frontend/design |
| Spot-verify | verify claim FAIL or not spot-checked (**pre-demo only**) |
| Traceability | tests: true but TRACEABILITY missing AC rows (**pre-demo only**) |
| Spec-layer rejection | Prior durable rejection and SoT not updated |

**Receipt when blocked:** `Blocker: graph — [first fail message]` — Alfred fixes internally; Bruce stays off the hook until ready.

---

## Counter-metric pairing (Goodhart guard)

When operational loop is green but counter-metric is red, Alfred repairs the **counter** first — never present demo to Bruce to “validate.”

Examples:

- Fox PASS + uncovered ACs → extend tasks / requirements, not demo
- Fast auto_proceed + missing converge artifact → run converge before demo
- Code rework after requirement rejection → `--docs-reconciled` before sub-step 3

---

## Work-graph provenance (session-digest / STATE.md)

Fox writes a **## Graph** block on every orient when graph engineering is on:

- work edge: phase / feature / sub-step → gate verdict
- loop health: operational · quality · governance · anchor
- demo readiness: mid-loop health **or** pre-demo PASS/FAIL

ponytail: full graph DB deferred — digest block is enough for audit and rejection triage.
Mid-loop orient never freezes `auto_proceed` via `graph_pre_demo` (that field is null until 4.5/5).

---

## Anti-patterns (never)

- Demo to Bruce when `graph_pre_demo.verdict === 'FAIL'`
- Retry code when graph says spec/anchor layer
- Tune away frozen anchors (Bruce demo, benchmark suite, Fox Lock SoT rule)
- Ask Bruce to pick loop vs graph

---

## Fox commands (Bruce invisible)

```text
node scripts/alfred-fox.mjs --graph-check [--feature FN] [--json]
node scripts/alfred-fox.mjs --wave-barrier [--feature FN] [--sub-step N] [--json]
node scripts/alfred-fox.mjs --robin-barrier [--feature FN] [--robin dick] [--json]
```

Writes `gothamFiles/.gate/FN-graph-check.json` and `FN-wave-barrier.json`. Orient exposes summary in `graph_health`, `graph_pre_demo`, and `graph_node_telemetry`.
