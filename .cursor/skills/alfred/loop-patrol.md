# Alfred — Loop patrol (overnight / unattended)

> Bruce says *overnight*, *headless*, or *finish [F-id] through sub [N]*. Alfred enables headless — Bruce never runs `/loop` unless he chooses to.

---

## When

- `gothamFiles/.alfred/custom.toml → headless_patrol = true` (Alfred sets on standing order)
- OR Bruce: *overnight*, *headless patrol*, *unattended until demo*

---

## Preferred: deterministic patrol runtime

```bash
node scripts/alfred-patrol.mjs --feature F3 --executor "<agent adapter command>"
```

- Alfred configures `patrol_executor_command`; Bruce never types it
- Process-level loop: orient → execute one bounded task → verify → record → decide
- Persists `patrol-runtime.json`, prompts, run IDs, telemetry, and benchmark summaries
- Crash-safe `--resume`; exclusive runtime lock; no duplicate concurrent patrol
- Max iterations, token budget, cost budget, executor timeout, 3× failure, 3× no-progress stops
- Stops at **demo gate** — Bruce *I approve* required
- `approval_policy = "risk"` plus `machine_approval = true` may auto-approve **low-risk only**
  after every configured hard gate passes. Medium/high risk always stops for Bruce.

**Executor invariant:** headless patrol cannot start without a configured, executable adapter. If `patrol_executor_command` is empty or its preflight fails, set the patrol state to blocked and report `Blocker: patrol executor not configured`; do not claim unattended execution and do not substitute Fox `--headless`.

**Supervised fallback:** offer to continue sub-steps in chat until demo (`workflow-calibration.md` §2). Example executor ships at `scripts/alfred-patrol-executor-example.mjs` — Alfred sets `patrol_executor_command` on standing order, Bruce never types it.

The executor adapter receives the prompt on stdin and:

- `ALFRED_PROMPT_FILE`, `ALFRED_RESULT_FILE`
- `ALFRED_RUN_ID`, `ALFRED_FEATURE`, `ALFRED_PHASE`, `ALFRED_SUB_STEP`
- `ALFRED_FRESH_CONTEXT=1` when GSD/Ralph-style context rotation is required

It writes result JSON with `status` and optional `usage` (`input_tokens`,
`output_tokens`, `cache_read_tokens`, `cache_write_tokens`, `cost_usd`).

### Fox one-iteration fallback

```bash
node scripts/alfred-fox.mjs --headless --feature F3 --once
```

This only prepares one dispatch iteration. It is not the autonomous runner.

---

## Optional interactive fallback: Cursor `/loop` (not headless — last resort)

**Alfred owns Bat-Loop.** Cursor `/loop` is a **manual fallback only** when no patrol executor exists and Bruce explicitly wants supervised continuation. It is **not** part of Alfred's default stack and must not run in parallel with `alfred-patrol.mjs` or Fox `--headless`.

Alfred may suggest — Bruce does not need to learn syntax:

```
/loop 30m Alfred: read @gothamFiles/.gate/preflight.json and @gothamFiles/.gate/STATE.md — execute next sub-step per loop-engineering.md; Fox orient first; Receipt only; stop at demo or STUCK.
```

This can help continue supervised work when no executor adapter is configured,
but it does not satisfy a headless/overnight request. Headless state remains
blocked until an executor passes preflight.

---

## Stops (non-negotiable)

- Demo sub-step 5
- `stuck: true` in orientation
- `context_quality: POOR`
- `max_iterations` reached
- token or cost budget reached
- executor fails 3×
- no state progress after 3 executor runs
- code review exceeds `patrol_max_review_cycles`
- required telemetry missing
- executor missing or not executable (block before first iteration)

---

## Release benchmark (9+ evidence)

Benchmark patrols must be tagged at creation:

```bash
node scripts/alfred-patrol.mjs --benchmark-scenario greenfield-web --executor "<adapter>"
```

Before any Alfred run, complete
`templates/benchmark-baseline.json.stub`, write it to
`gothamFiles/.gate/benchmark-baseline.json`, and set `locked: true`. The
baseline fixes model/version, runtime, prompt hash, config hash, and at least
three measured runs for every canonical scenario.

An independent evaluator writes one JSON file shaped like
`templates/benchmark-evaluation.json.stub`, plus the raw artifacts it cites.
Attach it once:

```bash
node scripts/alfred-benchmark.mjs --annotate \
  --run patrol-id \
  --evidence gothamFiles/.gate/evaluator-output/patrol-id.json
```

Evaluations are immutable. Every tagged attempt must be evaluated, each
scenario needs at least three runs, evidence and baseline hashes must remain
valid, and duplicate evidence is rejected. Failed or interrupted attempts
cannot be removed from the denominator.

```bash
node scripts/alfred-benchmark.mjs
```

---

## Morning receipt

```
Done: F3 · sub 4 · headless patrol paused at demo boundary
Gate: PASS
Next: Awaiting your approval, Master Bruce.
```
