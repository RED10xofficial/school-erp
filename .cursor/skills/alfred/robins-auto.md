# Alfred — Robins auto-dispatch

> Load when `orientation.json` → `parallel_opportunity` is set, or after demo approval when next milestone has independent work. **Alfred proposes; on YES Alfred dispatches** — Bruce does not copy briefings unless he prefers manual Robins (`robins.md`).

---

## Auto-detect (Fox orient + Alfred)

Same situations as `robins.md` — Alfred checks orient each turn:

- 2+ PRDs to write
- Architecture sub-docs independent
- Backend F2 + frontend F4 different features
- Spike + green feature
- design_system + feature OpenAPI ready

When `orientation.json` → `robin_auto_dispatch: true`, Alfred dispatches immediately — **no second ask**. Receipt notes Robin name.

Otherwise one line: *"Tim can [task] while we [task]. Proceed in parallel?"*

## File lock (before dispatch — mandatory)

Before dispatching any Robin, Alfred declares `file_locks[]` in `parallel[]` yaml:

```yaml
parallel:
  - id: P1
    robin: dick
    deliverable: apps/api/src/routes/f2.ts
    file_locks:
      - apps/api/src/routes/f2.ts
      - apps/api/src/middleware/auth.ts
  - id: P2
    robin: damian
    deliverable: apps/web/src/features/f2/LoginPage.tsx
    file_locks:
      - apps/web/src/features/f2/LoginPage.tsx
      - packages/shared/types/auth.ts   # ← shared file
```

**Collision rule:** if two Robins declare the same path in `file_locks[]`, Alfred **blocks parallel dispatch** and runs them sequentially. No exception.

Alfred states the collision before proposing parallel work:
*"Dick and Damian both need `packages/shared/types/auth.ts` — I will run them sequentially to avoid a conflict."*

Shared files (`packages/shared/`, `apps/api/src/lib/`, etc.) are treated as collision-likely by default. Alfred proposes sequential unless Bruce explicitly overrides.

---

## On YES — Cursor Task subagent (preferred)

When `.cursor/agents/robin-{name}.md` exists (installed via `install.mjs --install`), Alfred **@-references** that agent at the top of the Task prompt before FILES. Fox sets `robin_task.cursor_agent` in `robin-payloads.json`. Specialty and constraints come from the agent def — the table below is fallback when agents are absent.

When `orientation.json` → `robin_auto_dispatch: true`, Alfred dispatches immediately (no second ask).

Otherwise Alfred runs `node scripts/alfred-fox.mjs --robin-payloads` — reads `gothamFiles/.gate/robin-payloads.json` (or `orientation.json` → `robin_payloads`) and dispatches **Task** tool:

| Robin | subagent_type | readonly | Cursor agent (when installed) |
|-------|---------------|----------|--------------------------------|
| Dick | generalPurpose | false | `@.cursor/agents/robin-dick.md` |
| Jason | generalPurpose | false | `@.cursor/agents/robin-jason.md` |
| Tim | explore or generalPurpose | true for spike read | `@.cursor/agents/robin-tim.md` |
| Damian | generalPurpose | false | `@.cursor/agents/robin-damian.md` |
| Stephanie | generalPurpose | false | `@.cursor/agents/robin-stephanie.md` |

**Brief payload (Alfred constructs — compact format):**

```
FILES: @[path1] @[path2] (max 5)
MISSION: [one sentence — what to build]
DELIVERABLE: [exact file path to write]
STOP WHEN: [one condition]
DO NOT: ponytail; no yaml flags; no sub-step tracking
```

**Write-to-final rule:** Robin writes **directly to the final deliverable path** in the project — not a scratch file. No merge step needed. Alfred's review turn is a diff check, not a rewrite.

**Timeout rule:** if Robin Task has not written `DELIVERABLE` within the turn it was dispatched, Alfred checks once on the next user message. If still missing after that, Alfred logs `robin_timeout: true` in yaml `parallel[]`, **Receipt one line to Bruce** (*"Robin timed out — continuing sequential without dual review"*), and continues sequentially — no silent wait.

---

## Graph spawn policy + ownership

Every Robin dispatch carries `graph_id` / `run_id` / `node_id` / `node_kind=agent`.

| Rule | Behavior |
|------|----------|
| Nesting | Robins **must not** dispatch further Robins/Tasks (`may_spawn_agents: false`) |
| Inherit | `file_locks`, SoT paths, correlation IDs, org `owns[]` |
| Org mandate | Default owns by Robin role; override via `gothamFiles/.gate/org-graph.yml` |
| Outside owns | Soft warning; with `graph_org_strict = true` → dispatch blocked |
| Token budget | Soft cap `graph_node_token_budget` (default 80000) — warn in telemetry |
| Timeout | `sequential_fallback` — Alfred continues the main loop |

---

## Two-stage review (Superpowers pattern)

After Robin Task completes, Alfred dispatches **`reviewer_tasks.spec`** and **`reviewer_tasks.quality`** from `robin-payloads.json` (or `orientation.json → robin_payloads`) as **two readonly Tasks in parallel**. Fox builds full prompts; when agent defs exist, each Task `@`-references `@.cursor/agents/reviewer-spec.md` / `@.cursor/agents/reviewer-quality.md`.

Legacy inline prompts below — use only when `reviewer_tasks` missing from payload:

### Spec reviewer prompt (fallback)

```
You are a spec reviewer. Read the deliverable and the original mission brief.

FILES: @[deliverable path] @gothamFiles/docs/features/FN-[name].md @gothamFiles/openapi/fN.yaml

Check ONLY:
1. Every AC in the PRD has a matching implementation or test
2. Deliverable path matches what was requested (no wrong file location)
3. STOP WHEN and DO NOT constraints from the brief were respected
4. No scope added beyond the mission

Output format (mandatory):
VERDICT: PASS | FAIL
FIXES (only on FAIL): numbered list, file + line, one line each
```

### Quality reviewer prompt (fallback)

```
You are a quality reviewer. Read the deliverable code/docs.

FILES: @[deliverable path] @.agents/skills/[project]/SKILL.md

Check ONLY:
1. Ponytail: shortest working diff, no abstractions not in mission
2. Tests present and would actually fail before the fix (not trivially passing)
3. Security: no secrets hardcoded, auth middleware applied per PRD security section
4. No TODO/FIXME left without a tech_debt[] note
5. Lint would pass (scan for obvious issues — do not run tools)

Output format (mandatory):
VERDICT: PASS | FAIL
FIXES (only on FAIL): numbered list, file + line, one line each
```

### Unified patch (Alfred applies — one pass)

Alfred receives both reviewer outputs. If both `VERDICT: PASS` → if `robin_payloads.worktree` present, Fox `--worktree-merge --robin [name] --feature FN --deliverable [path]` → then Fox `--verify` → Receipt.

If any FAIL → Alfred merges all numbered FIXES from both reviewers into a **single deduplicated fix list**, applies all fixes in one turn, then re-runs Fox `--verify`. No second review round unless a fix introduced a new issue.

**Merge rule:** Alfred never asks Bruce about reviewer findings — it applies FAIL fixes autonomously and reports the count in Receipt: `Reviewer fixes applied: N · Gate: PASS`.

Bruce approves demo only — not Robin internals.

---

## Wave patrol (fresh context — sub-steps 2, 3, 4)

When `orientation.json` → `sequential_dispatch: true` (laptop / `max_parallel_tasks=1`), **do not** dispatch Wave/Robin Tasks — complete work in the main thread one task at a time.

When `orientation.json` → `wave_auto_dispatch: true` **and** `sequential_dispatch: false`, Alfred dispatches **one Task per pending execution task** (`FN-tasks.json`) — main thread stays lean; implementation/tests run in fresh subagent context.

**Fox:** `node scripts/alfred-fox.mjs --wave [--feature FN] [--sub-step N]` → `gothamFiles/.gate/FN-wave.json`

Fox now emits a **dependency DAG** with `file_ownership[]` per wave:

```json
{
  "waves": [
    {
      "id": "W1",
      "tasks": ["T1", "T2"],
      "depends_on": [],
      "file_ownership": {
        "T1": ["apps/api/src/routes/f2-users.ts", "apps/api/src/db/schema/users.ts"],
        "T2": ["apps/web/src/features/f2/UserList.tsx"]
      }
    },
    {
      "id": "W2",
      "tasks": ["T3"],
      "depends_on": ["W1"],
      "file_ownership": {
        "T3": ["apps/api/src/routes/f2-admin.ts"]
      }
    }
  ]
}
```

**Rules:**
- Tasks within the same wave run in **parallel** (independent, non-overlapping `file_ownership`)
- Tasks in later waves run only after all prior wave tasks complete (`depends_on` respected)
- If two tasks in the same wave claim the same file → Fox demotes the later task to the next wave
- Each Task subagent receives its `file_ownership[]` in the brief → restricted to those paths only

**Alfred loop (main thread):**
1. `@gothamFiles/.gate/STATE.md` — patrol memory, not chat history
2. Read `wave_payloads.waves[0].dispatch` → dispatch all W1 tasks in parallel as Tasks
3. Await W1 completion → `node scripts/alfred-fox.mjs --tasks --feature FN --pass Tn` per task
4. If `depends_on` met → dispatch W2 tasks
5. Repeat until `runFeatureTasksGate` PASS
6. Fox `--verify` (scoped) → yaml flag → Receipt ≤4 lines

**Main thread keeps:** orient, yaml, gate, merge receipts. **Never** paste full implementation into chat.

**Sub-steps that stay main thread:** 0, 1 (OpenAPI), 4.5, 5 (demo).

Disable fan-out: `alfred.toml → max_parallel_tasks = 1` (laptop default) or `wave_executor = false`.  
Note: `wave_auto_dispatch = false` alone only blocks *silent* auto-dispatch — `wave_opportunity` can still appear unless sequential/`wave_executor` is off.

---

## On NO

Sequential. Alfred continues lowest incomplete sub-step. No nag until next opportunity.

---

## Manual fallback

Bruce: *brief Robins manually* → full `robins.md` copy/paste format.

---

## yaml

Append to `parallel[]`:

```yaml
- id: P1
  robin: tim
  task: "F3 spike"
  status: in_progress | done
  started_at: ISO
```

Alfred clears `parallel[]` when missions merged.
