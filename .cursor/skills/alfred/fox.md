# Alfred — Fox (Lucius Fox)

> **Bruce never invokes Fox.** Alfred delegates silently. Load this file only when Alfred assigns technical depth — never in bare LEAN unless Fox work is active.

**Fox** is Alfred's technical arm: gates, verification evidence, brownfield scan, yaml/disk sync, smoke checks, CI parity. Bruce hears *"I've asked Fox to verify the cave"* — not command names.

---

## When Alfred delegates to Fox

| Trigger | Fox runs | Bruce sees |
|---------|----------|------------|
| Every activation (silent) | `node scripts/alfred-fox.mjs --orient` | One line in Alfred's opening if useful |
| Every orient (silent) | reads `steering.md` + `guardrails.md` if present | Alfred acts on steering before sub-step |
| After backend/frontend sub-step | `--verify` + `--verify-evidence` | Receipt: Gate · evidence |
| After any gate FAIL | `--guardrails --append` | Zero — Fox writes Signs silently |
| Same gate FAIL 3× in one session | `--stuck` | Receipt: `Blocker: STUCK — [cause]` |
| Before PRD (Bat-Loop) | `--clarify` | Blocks if `OPEN_QUESTIONS.md`, `open_questions[]`, missing FEATURE_LIST, or discovery incomplete |
| Before demo approval | `--verify` + `--design-gate` + `--converge` + **`--graph-check` when `graph_engineering_effective: true`** + optional `--smoke` | *Fox confirms coverage* |
| Pre-demo graph (when graph on) | `--graph-check` · also chained from `alfred-gate --converge` | Silent unless FAIL — Alfred fixes before inviting Bruce |
| After `/impeccable audit` | `--impeccable-audit --feature FN --verdict PASS --report path.md` | Provenance-bound stamp (`report_hash` + UI fingerprint) |
| After `/impeccable critique` | `--design-critique --feature FN --verdict PASS --report path.md --scores scores.json` | Bound stamp + scored critique dimensions |
| After upgrade / *system is hanging* | `--ram-safe` (or `--ram-safe --check`) | *Pinned RAM-safe scheduler — quality gates unchanged* |
| Before demo (UI) | `--design-spot-verify --feature FN` | Re-validates stamp hashes + rendered evidence |
| Image-derived UI (PRD cites refs) | `--design-gate` validates `FN-image-map.json` + smoke `reference_pairs[]` when High/Pixel | Blocks demo without ref vs built evidence |
| After sub-step 1 (OpenAPI) | `--requirements` | (silent unless FAIL) |
| After sub-step 2 (tests) | `--analyze` | (silent unless FAIL) |
| Before PRD phase (post-discovery) | `--clarify` | *Fox found [N] gaps before PRDs* |
| First Alfred in existing repo (RETROFIT) | `--context` | *Fox mapped the existing cave* |
| Gate FAIL or yaml drift | `--doctor` | *Fox found [N] issues — fixing* |
| Cave inspection + every commit (tier 3) | `--secret-scan` | Silent unless a real secret found |
| With `--dependency-audit` (new deps, RETROFIT intake) | `--license-check` | *Licenses: clean* or *[N] conflicts* |
| Start of sub-step 3/4 in team mode | `--reserve` | Silent unless another developer holds the file |
| File in `files[]` exceeds 300 lines | `--doc-shard` → updates `file_slices[]` | Zero — preflight sliced silently |
| Quarterly / model upgrade | `--context-audit [--force]` | Recommendations in `context-audit.json` — Bruce approves cuts |
| End of every sub-step | `--session-digest --append` | Zero — appended silently |
| Milestone all demo_approved | retro prompt in orient | Alfred asks *what did we learn?* only if Bruce wants |
| CI / headless | `node scripts/alfred-ci.mjs` | (no Bruce interaction) |

Alfred runs Fox commands in the **same turn** — Bruce does not run terminal unless he chooses to.

---

## Verification iron law (Fox enforces)

```
NO PASS CLAIM WITHOUT FRESH EVIDENCE IN THIS SESSION
```

1. **Identify** — what command proves the claim?
2. **Run** — full command (Fox or Alfred shell)
3. **Read** — exit code + output
4. **Record** — `gothamFiles/.gate/verify-last.json` via `--verify-evidence`
5. **Claim** — only with evidence cited

| Forbidden | Required |
|-----------|----------|
| *Should pass*, *looks good* | *34/34 pass* (paste count or exit 0) |
| Previous run from earlier chat | Fresh run this turn |
| Linter only for "build passes" | Actual build/test command |
| Tests green, coverage unchecked | Coverage vs TEST_STRATEGY.md pyramid (when runner supports `--coverage`) |
| \--source alfred_estimate\ for PASS claim | \--source script\ — real exit code from terminal this turn; estimate auto-downgrades to CONCERNS |

**Dependency install check (after any sub-step 3 that adds packages):** Fox detects if `package.json` changed in the sub-step. If yes:
1. Run `npm audit --audit-level=high` (or `yarn audit --level high`) — HIGH/CRITICAL CVE → gate CONCERNS
2. Check lock file is committed (`yarn.lock` or `package-lock.json` present and not in `.gitignore`) — missing or gitignored lock file → gate FAIL
Alfred states: *"Fox ran a dependency check — [N] new packages, audit clean, lock file committed."*

**Coverage check (after sub-step 3 + 4 verify):** Fox reads `TEST_STRATEGY.md → ## Pyramid` for declared thresholds. Runs `vitest run --coverage` / `jest --coverage` / `pytest --cov` if available. Below target → CONCERNS; logs `{ "coverage": { "lines": N, "target": N, "verdict": "CONCERNS" } }` in `verify-last.json`. Upgrades to FAIL only when `custom.toml → coverage_required = true`.

**TDD red-green (bat-signal + sub-step 2):** revert fix → test **must fail** → restore → pass. Fox logs in `verify-last.json` → `tdd_red_green: true`.

**Flaky-test guard (any verify run with a mixed result):** if a test fails, then passes on an immediate re-run with no code change in between, Fox does **not** accept the second run alone as PASS. It re-runs a third time:
- 2/2 green on re-runs 2 and 3 → PASS, log `flaky_retry: { attempts: 3, verdict: "pass_after_retry" }` in `verify-last.json`, and append the test name to `gothamFiles/.gate/flaky-tests.md` (not a Sign — a watchlist)
- Any of the re-runs fails again → **not** a PASS; this is a real failure, not flakiness — proceed to normal FAIL handling (Sign, STUCK counter increments as usual)

A test already listed in `flaky-tests.md` gets the 3-run treatment automatically on every verify, without needing a first failure to trigger it. `--stuck` counts only **hard** FAILs (same failure on every re-run) toward the 3× STUCK threshold — a flaky pass never advances or resets the STUCK counter.

---

## `--guardrails` (self-improving failure memory)

```bash
node scripts/alfred-fox.mjs --guardrails --append --sub-step N --cause "description"
```

After any gate **FAIL**, Fox appends one "Sign" to `gothamFiles/.gate/guardrails.md`:

```markdown
## Sign — [sub-step] · [date]
Cause: [one line — what failed]
Never again: [one line — what Alfred must not repeat]
```

**Orient reads guardrails.md first** — included in `preflight.json → files[]` (max 30 lines; Fox trims oldest Signs when file exceeds 50 lines). Alfred applies the active Signs before each sub-step. Bruce never sees the file; Alfred never mentions it unless a Sign blocked a step.

**Self-update rule:** If Bruce corrects a decision mid-loop (*"don't do X again"*), Fox appends a Sign that session. Signs persist across fresh chats — they are the project's institutional memory.

---

## `--plan-check` (before backend)

```bash
node scripts/alfred-fox.mjs --plan-check --feature F2
```

Every PRD AC must map to a task in `FN-tasks.json`. FAIL blocks sub-step 3 when `plan_check_required = true`.

## `--development-gate` (after sub-step 3, before `backend: true` or demo)

```bash
node scripts/alfred-fox.mjs --development-gate --feature F2
```

Enforces: TDD red-green when `superpowers_strict`; `migration_reviewed` when `migration_added`; `query_review` when database project; dangerous migration patterns; external API timeouts when PRD mentions third-party services. Also runs inside `--converge` and yaml sync when `backend: true`.

Output: `gothamFiles/.gate/F2-development.json`

## `--research` (kickoff — discovery)

```bash
node scripts/alfred-fox.mjs --research
```

Writes `gothamFiles/.gate/kickoff-research.md` + parallel lane payloads (stack / product / architecture / pitfalls). Alfred may dispatch Robins; Bruce only answers residual gaps.

## FAIL layer (`failure_layer` on orient)

When gate FAIL, STUCK, or `bruce_action: block`, orient sets `failure_layer`:

| Value | Fix |
|-------|-----|
| `intent` | Clarify brief / resolve open questions / intent-debt reconcile — **no code** |
| `spec` | PRD, OpenAPI, AC, architecture — then re-verify |
| `code` | Implementation / tests / lint |

Alfred Receipt includes `Layer:`. Do not patch code when layer is `intent` or `spec`.

## `--stuck` (STUCK protocol — 3× same FAIL)

```bash
node scripts/alfred-fox.mjs --stuck --sub-step N --cause "description"
```

Fox tracks `verify-last.json` fail counts per sub-step. When the **same FAIL reason appears 3 times** in one session:

1. Fox sets `stuck: true` + `stuck_cause: "…"` in `orientation.json`
2. Appends the blocker to `gothamFiles/.gate/session-digest.md` → `## STUCK [date]` block
3. Appends a Sign to `guardrails.md` (so next session won't repeat)
4. Alfred **stops the loop** — does not retry

Alfred receipts:
```
Done: [last attempted action]
Gate: FAIL
Blocker: STUCK — [cause in ≤8 words]. Awaiting Master Bruce.
```

Bruce resolves the blocker (provides missing info, changes approach, or says *proceed anyway*). Fox clears `stuck: true` on next orient after yaml changes.

---

## `--clarify` (pre-PRD coverage scan)

```bash
node scripts/alfred-fox.mjs --clarify
```

Run **once, automatically, before PRD phase begins** (after discovery is marked done). Fox scans:
- Open questions, FEATURE_LIST presence, discovery done, thin CONSTRAINTS/NFR
- **Platform baseline** — auth/RBAC + profile baselines (data-platform ingest/quality, integration webhook/retry)
- **Domain completeness** — `## Domain associations`, `## Domain workflows`, `## Entity surfaces`, `## Role actions`, `## Reporting & analytics` (when triggered)
- **Clarify coverage** — `risk: high` without spike; OAuth/payment/storage/email implied without CONSTRAINTS/NFR/OUT_OF_SCOPE; PII/compliance without audit/retention/soft-delete account; **hot-path features** without NFR Capacity profile, FEATURE_LIST architecture signals, PRD architecture sections, or ARCHITECTURE registry (`REALTIME_ARCH` scan)
- Skill procurement + SDLC evidence gaps
- After PRDs exist: non-F1 PRDs missing edge-case harvest (`[edge case]` AC or `None — rationale`)

Outputs blocking gaps as `gothamFiles/.gate/clarify-gaps.md`. Alfred presents to Bruce in **one turn** — not as an interview, as a named list:

*"Fox found 3 gaps before PRDs begin, Master Bruce: [1] Domain associations missing; [2] OAuth implied but undeclared in CONSTRAINTS; [3] F6 risk: high with no spike. Shall I resolve these or park OPEN_QUESTIONS?"*

Bruce answers once; Alfred records resolutions and proceeds to PRD. Gaps left unresolved → `OPEN_QUESTIONS.md` automatically.

---

## `--doc-shard` (populate `file_slices[]` in preflight)

```bash
node scripts/alfred-fox.mjs --doc-shard --file gothamFiles/docs/ARCHITECTURE.md
```

When Fox detects any file in `preflight.json → files[]` exceeds **300 lines**, it runs `--doc-shard` for that file:

1. Identifies the section headings (`## Heading`) relevant to the current sub-step (e.g., sub-step 3 backend → only `## Backend` + `## Database` sections of ARCHITECTURE.md)
2. Emits line ranges into `preflight.json → file_slices[]`:

```json
"file_slices": [
  { "file": "gothamFiles/docs/ARCHITECTURE.md", "lines": "1-12,45-80", "reason": "backend + database sections for sub-step 3" }
]
```

Alfred loads only the declared slice — not the whole file. Fox updates slices each sub-step as the relevant sections change. Bruce never sees this; loading is transparent.

**Skip:** files shorter than 300 lines — no slicing needed. `project-status.yml` always loaded whole (structural).

---

## `--session-digest --append` (append-only cross-session log)

```bash
node scripts/alfred-fox.mjs --session-digest --append --phase discovery --feature F2 --sub-step 3
```

After every sub-step completion, Fox appends a block to `gothamFiles/.gate/session-digest.md`:

```markdown
## [date] · [phase] · [feature] · sub [N]
Shipped: [last Receipt "Done" line]
Gate: [PASS|CONCERNS|FAIL]
Next: [next sub-step from orient]
[Blocker: only if STUCK or FAIL]
```

**This is append-only** — Fox never overwrites prior blocks. On fresh chat, Alfred reads the **last 2–3 blocks** only (included in `preflight.json → files[]` as a slice `file_slices[]`). This is the cross-session handoff — Alfred reconstructs *where we were* from the digest, not from chat history.

**Trim rule:** When digest exceeds 100 lines, Fox archives blocks older than current milestone into `gothamFiles/.archive/session-digest-M[N].md` — active file stays ≤50 lines.

---

## `--orient` (silent Bat-computer + gate snapshot)

Alfred runs at **start of every turn** (or trusts cached snapshot when `project-status.yml` unchanged):

```bash
node scripts/alfred-fox.mjs --orient [--json] [--recompute]
```

**Token rule:** orient returns cached `orientation.json` when yaml mtime matches and snapshot is fresh — use `--recompute` only after yaml edits.

Writes `gothamFiles/.gate/orientation.json` (agent hot-path), `orientation-detail.json` (full config / checklists / procurement plans), and **`gothamFiles/.gate/STATE.md`** (lean patrol memory — GSD-style; Bruce never edits). Preflight does **not** embed orientation.

Hot-path fields:

- `phase`, `feature`, `sub_step`, `track`, `complexity`, `next`, `gate_verdict`
- `context_fingerprint` — ties verify evidence to patrol state
- `context_quality` — **PEAK** | **GOOD** | **DEGRADING** | **POOR** — sub-step load + byte signal merged
- `context_bytes` / `context_tokens` / `context_signal` — **OK** | **WARN** (≥70k tokens) | **ROTATE** (≥80k tokens). Smart Ralph-style: bytes from preflight `files[]` accumulate per patrol; estimate `tokens = bytes ÷ 4`. **WARN** → wrap up; **ROTATE** → `new_chat_required`, reset counter, block heavy sub-steps
- `stuck` — `true` when same FAIL appears 3× this session; `stuck_cause` holds the reason
- `steering_pending` — `true` when `gothamFiles/.gate/steering.md` is non-empty and unread this orient
- `change_folder` — brownfield change packet when RETROFIT / bat-signal / gotham-lite
- `patrol_state` — path to STATE.md for fresh Task / Wave / Robin dispatches
- `inferred_track` — bat-signal | gotham-lite | gotham | oracle
- `parallel_opportunity` — null or `{ robin, task }` hint
- `robin_payloads` — ready Task brief when parallel work detected (`--robin-payloads` writes `robin-payloads.json`); includes `dependency_edges` DAG + `file_ownership[]` per Robin, plus `reviewer_tasks.spec` / `reviewer_tasks.quality` (readonly spec + quality reviewers). Hot orient **keeps** `robin_payloads` whenever Fox built them — even when `robin_auto_dispatch: false` (sequential laptop mode still needs reviewer briefs).
- `cursor_agents` / `cursor_commands` — detected `.cursor/agents/*.md` and `.cursor/commands/*.md` (Robin + Alfred slash shortcuts)
- `cursor_surfaces_missing` / `cursor_surfaces_install_hint` — when Robin agents or core slash commands absent; `alfred-next` nudges `install.mjs --install`
- `environment_mcp_detected` / `environment_plugins_detected` / `installed_cursor_plugins` — live MCP + marketplace plugin inventory for procurement
- `rework` — resume checkpoint after demo rejection
- `bruce_action` — `approve` | `none` | `block` (only `approve` when demo pending)
- `fox_tasks` — what Fox ran this orient

**Steering check (every orient):** Fox reads `gothamFiles/.gate/steering.md` — if non-empty, sets `steering_pending: true`. Alfred reads steering content **before** executing next sub-step and acts on it (scope change → `scope-change.md`; correction → apply immediately). Fox clears steering.md after Alfred acts (sets it to empty). Bruce can write to steering.md between turns for mid-loop course corrections without interrupting execution.

## `--spot-verify` (iron law — before converge/demo)

```bash
node scripts/alfred-fox.mjs --spot-verify
node scripts/alfred-gate.mjs --spot-verify
node scripts/alfred-fox.mjs --design-spot-verify --feature F2
```

Fox re-runs the last `verify-last.json` claim, scoped to matching feature
tests when available. A successful rerun upgrades the entry to
`source: fox_spot_verify`; mismatch is a **hard FAIL** and agent-reported
evidence cannot support a PASS until this succeeds.

**What spot-verify does (code):** re-runs the package script named in the claim,
checks exit 0, fingerprints sources. It does **not** re-measure contrast ratios,
focus rings, or responsive breakpoints in a browser.

**Design stamps — separate design-spot path:** `--impeccable-audit` and
`--design-critique` require provenance (`--report` or `--report-hash`, plus
`command` and UI `source_fingerprint`). Bare `--verdict PASS` is rejected.
When `design: true`, `--spot-verify` also calls design-spot revalidation:
- Re-checks critique/audit stamp hashes against current UI fingerprint
- Re-validates rendered-quality JSON when `rendered_quality_required`
- Does **not** claim browser contrast/focus re-measure — that lives in the
  project's Playwright/axe adapter evidence
- Passes upgrade stamps to `source: fox_spot_verify`

```bash
# Provenance-bound stamps (required)
node scripts/alfred-fox.mjs --impeccable-audit --feature F2 --verdict PASS \
  --report gothamFiles/.gate/F2-impeccable-report.md --command "impeccable audit"
node scripts/alfred-fox.mjs --design-critique --feature F2 --verdict PASS \
  --report gothamFiles/.gate/F2-critique-report.md \
  --scores gothamFiles/.gate/F2-critique-scores.json
```

## `--robin-payloads` / `--rework`

```bash
node scripts/alfred-fox.mjs --robin-payloads [--json]
node scripts/alfred-fox.mjs --rework --feature F2 --sub-step 4 --reason "demo rejected"
```

Robin payloads: compact Task dispatch brief for Dick/Damian/Jason/Tim/Stephanie.
Each payload includes **`reviewer_tasks`** — Fox-built readonly Task prompts for `@.cursor/agents/reviewer-spec.md` and `@.cursor/agents/reviewer-quality.md` when installed. Alfred dispatches both in parallel after Robin completes (`robins-auto.md`).
Rework: writes `gothamFiles/.gate/rework.json` so Alfred resumes the rejected sub-step without yaml surgery.

## `--environment-scan` (MCP / plugins / Cursor surfaces)

```bash
node scripts/alfred-fox.mjs --environment-scan [--json]
```

Fox re-runs live detection (project `mcps/`, `.cursor/mcp.json`, `~/.cursor/plugins/cache|local`, `.cursor/agents/`, `.cursor/commands/`) and returns:

- `environment_procurement_plan` — full checklist with `mcp_detected`, `plugins_detected`, `installed_cursor_plugins`, `cursor_agents`, `cursor_commands`
- `manifest_sync` — `{ updated, appended, written }` from `syncEnvironmentManifestDetection` (updates existing rows; **appends** newly detected items missing from `ENVIRONMENT-MANIFEST.yml`; never overrides `skipped` / `bruce_manual_done`)

Orient runs the same manifest sync silently when the manifest file exists.

## `--tasks` / `--wave` / `--change-*` / `--worktree-merge` / `--discover-standards` / `--demo-pack`

```bash
node scripts/alfred-fox.mjs --tasks --feature F2          # sync FN-tasks.json from execution packet
node scripts/alfred-fox.mjs --tasks --feature F2 --pass T1   # marks pass + auto-commit (Conventional Commits, imperative)
node scripts/alfred-fox.mjs --feature-commit --feature F1   # feature gate — ROADMAP + CHANGELOG required first
node scripts/alfred-fox.mjs --demo-approve --feature F2     # Bruce said I approve — Fox-stamped .approvals/F2.demo
node scripts/alfred-fox.mjs --fix-pending --slug checkout-oauth --summary "..." --repro "1. ..."  # bat-signal ready for verify
node scripts/alfred-fox.mjs --fix-approve --slug checkout-oauth   # Bruce said bug fixed
node scripts/alfred-fox.mjs --fix-commit --slug checkout-oauth [--scope checkout]  # after fix-approve stamp
node scripts/alfred-fox.mjs --context-bytes [--add N] [--reset]  # Ralph byte counter; orient accumulates preflight sizes
node scripts/alfred-fox.mjs --wave [--feature F2] [--sub-step 3]  # fresh Task payloads per pending task
node scripts/alfred-fox.mjs --change-init [--feature F2]   # brownfield change folder (orient also auto-runs)
node scripts/alfred-fox.mjs --change-archive [--feature F2]  # merge delta → gothamFiles/specs/ on demo_approved
node scripts/alfred-fox.mjs --worktree-merge --robin dick --feature F2 --deliverable path/to/file
node scripts/alfred-fox.mjs --discover-standards [--force]  # RETROFIT → STANDARDS.md
node scripts/alfred-fox.mjs --demo-pack --feature F2        # stakeholder demo summary
node scripts/alfred-fox.mjs --map [--force]                 # GSD-style codebase map → MAP-REPORT.md
node scripts/alfred-fox.mjs --reconcile [--feature F2]      # spec drift + converge
node scripts/alfred-fox.mjs --tasks-export [--feature F2] [--provider gitlab]
node scripts/alfred-fox.mjs --headless [--feature F2]       # one dispatch iteration only
node scripts/alfred-fox.mjs --rendered-quality --feature F2 --input evidence.json
node scripts/alfred-fox.mjs --story-shard --feature F2 --task T1
node scripts/alfred-fox.mjs --ide-rules                     # .cursor/rules/alfred-project.mdc
```

`--rendered-quality` rejects stub/placeholder sources (`rendered-quality-adapter-stub`, `alfred`, `pending`). Wire the project's Playwright/axe adapter; the shipped stub exits 1 and cannot stamp PASS.

Spec query (Fox/CI): `node scripts/alfred-spec.mjs query --feature F2 --open-ac`

**Deterministic patrol + evidence:**

```bash
node scripts/alfred-patrol.mjs --feature F2 --executor "<agent adapter>"
node scripts/alfred-patrol.mjs --resume --executor "<agent adapter>"
node scripts/alfred-metrics.mjs --report
node scripts/alfred-benchmark.mjs --json
```

`alfred-patrol` owns process-level iteration, locks, crash-safe state, budgets,
STUCK/no-progress breakers, telemetry, and risk-based approval. It does not
replace Alfred skills or Fox gates. Default approval remains Bruce-only.

**Orientation fields (Bat-computer):**
- `auto_proceed` — Alfred runs next sub-step while gate PASS (Bruce approves demo only)
- `fresh_patrol` / `new_chat_required` — start new chat at sub-step boundary; `@STATE.md` not chat history
- `fresh_chat_prompt` — copy-paste one-liner for Bruce's next Agent window (mirrored in `preflight.json` when fresh chat recommended)
- `graph_node_telemetry` — per-node runs/tokens by tier (`graph-nodes.jsonl`)
- `context_quality` — PEAK | GOOD | DEGRADING | POOR; merged with `context_signal`
- `context_signal` — OK | WARN | ROTATE (70k/80k token thresholds; configurable in custom.toml)
- `auto_commit` — when true, `--tasks --pass` runs atomic git commit per task (`commit-convention.md`, imperative mood)
- **Feature commit gate** — after demo, Alfred prompts Bruce; on approval syncs ROADMAP + CHANGELOG then `--feature-commit` (never skipped between features)
- **Fix commit gate** — bat-signal / nano: repro steps → Bruce *bug fixed* → `--fix-approve` + `--fix-commit` (never skip after verify)
- `stuck` / `stuck_cause` — STUCK protocol active; Alfred halts loop
- `steering_pending` — Bruce wrote to steering.md; Alfred reads before next sub-step
- `robin_auto_dispatch` — Robin Task brief ready; may include `worktree` path + `dependency_edges` DAG
- `max_parallel_tasks` / `sequential_dispatch` / `adversarial_review` — default `1` (main-thread only, `adversarial_review: inline`); `0` = unlimited fan-out when team allows. Same gates; serial work uses more time, not more RAM.
- `wave_opportunity` / `wave_auto_dispatch` / `wave_required` — sub-steps 2/3/4: fresh Task per task when `sequential_dispatch: false`; null when laptop sequential
- `context_budget` — wave_required, recommend_fresh_chat, utilization
- `superpowers_skills` — bundled TDD/verification skills in preflight
- `stack_preset` — matched from CONSTRAINTS via Fox presets
- `change_folder` — `gothamFiles/changes/FN-slug/`; archives to `gothamFiles/specs/{domain}/spec.md`

---

## `--context` (brownfield — once per repo)

When `detectMode() === RETROFIT` and no `gothamFiles/docs/PROJECT-CONTEXT.md`:

```bash
node scripts/alfred-fox.mjs --context [--force]
```

Fox scans: layout, `package.json` / stack files, test dirs, CI, env patterns. Writes ≤80 lines. Sets `project.fox.context_generated: true` in yaml.

Alfred `@` PROJECT-CONTEXT in LEAN preflight for retrofit (counts toward max 5).

---

## `--doctor`

Health check — Alfred runs when install looks broken or gate repeatedly FAIL:

```bash
node scripts/alfred-fox.mjs --doctor [--fix] [--json]
```

Checks: skill, Ponytail, hooks, scripts, stale orientation, orphan approvals, TRACEABILITY gaps. `--fix` → idempotent `install.mjs --install`.

---

## `--ram-safe` (hang / RAM spike — common after upgrade)

Install merges **missing** `alfred.toml` keys only. An old `max_parallel_tasks = 0` (unlimited Wave/Robin) is kept and can hang a laptop. Overrides in `gothamFiles/.alfred/custom.user.toml` **win over** `alfred.toml` — apply must fix every layer.

Bruce: *system is hanging* / *apply RAM-safe config* / *System is hanging — can you do the needful* (during Alfred work, not only after upgrade).

```bash
node scripts/alfred-fox.mjs --ram-safe [--check] [--json]
node scripts/alfred-fox.mjs --ram-safe-restore [--json]
```

`--check` inspects only (exit 1 when `hanging_risk`). Apply pins scheduler keys in all config layers, snapshots prior values to `gothamFiles/.alfred/ram-safe-backup.json`, clears orient cache. **Never** sets `coverage_required` / `smoke_required` / `converge_required` false in `alfred.toml`.

**Scope limits** (inspect JSON `scope_limits`): does not cap context tokens, CBM full index, graph node budgets, or Impeccable bundle load. `laptop_mode` may relax scaffold-phase gates via `applyLaptopModePreset`; demo sub-steps stay gated.

**Windows / Cursor hang runbook:** close extra agent chats; reload Cursor; Task Manager → end stray `node`/`Cursor` if RAM pegged; run `--ram-safe`; say *pause* if mid-loop; avoid CBM full index + Wave on 8 GB RAM.

---

## `--planning-brief` (enterprise — offline planning package)

```bash
node scripts/alfred-fox.mjs --planning-brief
```

When `complexity: enterprise` is inferred at kickoff (10+ features, oracle track, or Bruce signals a large engagement), Alfred offers **once**:

*"If I may, Master Bruce — this is a substantial engagement. Running discovery and PRD phases on a flat-rate web LLM would save significant metered cost. I can prepare a planning brief you take offline, then bring the filled artifacts back here for architecture and build. Shall I?"*

On yes: Fox writes `gothamFiles/.gate/planning-brief.md` — a self-contained document with: all gap-scan questions from the Architecture Interview template, NFR.md template, FEATURE_LIST format, PRD template per feature, and "bring back these files" checklist. Bruce takes it to any web chat, fills it out, and returns the artifacts. Alfred picks up at architecture phase without re-discovery.

On no: Alfred proceeds in-session normally. Offer is never repeated.

---

## Milestone archiving (after all features demo_approved)

**Trigger:** all features in a milestone reach `demo_approved: true`.

Fox runs `--archive --milestone MN`:

1. Moves `gothamFiles/docs/features/FN-*.md` → `gothamFiles/.archive/MN/docs/features/`
2. Moves `gothamFiles/openapi/fN.yaml` → `gothamFiles/.archive/MN/openapi/`
3. Moves `gothamFiles/.approvals/FN.demo` → `gothamFiles/.archive/MN/.approvals/`
4. Writes `gothamFiles/.archive/MN/MANIFEST.md` — one-line summary per feature
5. Updates `preflight.json` — removes archived paths from `files[]`

**Rule:** Alfred **never** reads archived files in future sessions. Active context is `gothamFiles/docs/` only. If Bruce asks *"what did F3 do?"* — Alfred reads the archive manifest, not the full PRD.

**Token impact:** after archiving a 5-feature milestone, preflight shrinks by ~5 files. Every subsequent LEAN turn saves those reads.

---

## Session notes (after every sub-step with a lesson)

After any sub-step where Alfred encounters a non-obvious gotcha, workaround, or decision that would affect future loops, Fox appends one bullet to `.agents/skills/[project]/SKILL.md` → `## Session notes` section:

```markdown
## Session notes
- [FN sub-step N · date]: [one line — what to remember, e.g. "Drizzle requires explicit transaction on multi-table writes"]
```

**Trigger:** Alfred judges whether the lesson is worth recording — not every sub-step. Signals:
- A library behaved differently than expected (Context7 gap)
- A naming or folder convention was clarified mid-loop
- Bruce overrode a default and the override should persist
- A test revealed a behaviour that affects other features

**Token rule:** Alfred appends one bullet — does not re-read the full project skill every sub-step. Fox runs `--verify-evidence` first; session note is appended in the same turn.

**Re-distillation trigger:** When session notes accumulate **≥1 high-signal bullet** (library gotcha, auth quirk, naming convention clarified by Bruce, test revealing cross-feature behaviour) OR ≥3 any-signal bullets since last distillation — whichever comes first. Alfred re-distils at the next sub-step start (not mid-loop). Re-distillation = read session notes + existing rules → merge conflicts → rewrite `## Session notes` as permanent rules where appropriate. Takes one turn; Bruce sees one line: *"Fox updated the project skill — [N] patterns promoted."*

---

## Milestone retro (P2 — Bruce pulls)

When all milestone features `demo_approved` and Bruce says *retro*, *what did we learn*, or Alfred suggests after ship:

- Write `gothamFiles/docs/retro/M[N]-retro.md` — shipped, slipped, debt, one process fix
- Update `TECH_DEBT.md` priorities
- Alfred proposes next milestone adjustment — Bruce *proceed* to continue

No retro unless Bruce assents or asks.

When sub-step 5 pending and feature has UI ACs:

- Alfred uses **browser MCP** (snapshot critical path from PRD)
- Screenshots → `gothamFiles/.gate/demo-FN/`
- **Image-derived High/Pixel:** include `reference_pairs[]` in smoke JSON — each pair: `screen`, `ref_path`, `built_screenshot`, `reference_match: PASS`, `evidence`
- The browser/E2E runner writes status, exercised AC paths, independent source,
  and screenshot paths to compact JSON
- Fox stamps it against current source:
  `node scripts/alfred-fox.mjs --smoke --feature FN --input smoke-result.json`
- Fox hashes screenshots; `--converge` hard-blocks missing, changed, stale,
  AC-less, or non-PASS smoke evidence when
  `smoke_required = true` (the default)
- Bruce *I approve* still remains the default final gate

---

## `--verify-evidence`

After any verify run:

```bash
# Fox executes npm script or --command and stamps only when exit matches:
node scripts/alfred-fox.mjs --verify-evidence --claim "tests" --exit 0 --summary "34/34 pass" --source script --feature F2

# Polyglot / custom runner:
node scripts/alfred-fox.mjs --verify-evidence --claim verify --exit 0 --summary "pytest 42 passed" \
  --source script --command "pytest -q"

# Agent-reported without script source → rejected for PASS:
node scripts/alfred-fox.mjs --verify-evidence --feature F2 --claim "tests" --exit 0 --summary "34/34 pass"

# Reasoning without a runner can never support PASS:
node scripts/alfred-fox.mjs --verify-evidence --claim "tests" --exit 0 --summary "looks ok" --source alfred_estimate

# TDD red-green (sub-step 3 gate — bare --tdd rejected):
node scripts/alfred-fox.mjs --verify-evidence --feature F2 --claim tests --exit 0 \
  --summary "red fail then green pass" --source script --tdd --tdd-red-exit 1 --tdd-green-exit 0
```

## `--a11y-stamp` / `--skip-field`

```bash
node scripts/alfred-fox.mjs --a11y-stamp --feature F2 --runner axe --source axe-report.json --serious 0 --critical 0
node scripts/alfred-fox.mjs --skip-field --feature F2 --field backend --reason "static site — no API layer"
```

## `--stamp-context7`

After Context7 MCP `resolve-library-id` + `query-docs` calls (before changing package.json):

```bash
node scripts/alfred-fox.mjs --stamp-context7 \
  --packages react,vite \
  --library-ids /facebook/react,/vitejs/vite \
  --query-hash <sha256 of queries>
```

Fox rejects timestamp-only stamps — `library_ids` and `query_hash` are required.

**`evidence_source` rule:** `--source script` requires Fox to **execute** the npm script (from `--claim`) or `--command` this turn — stamps include `script_executed_at`. Agent-reported PASS without execution is rejected. `alfred_estimate` can never support PASS. `--spot-verify` still upgrades stale entries.

Appends to `gothamFiles/.gate/verify-last.json` with ISO timestamp.

Gate: block writing `demo_approved: true` if verify-last older than code changes (Fox `--doctor` flags stale).

---

## Custom config

Fox reads merge (later wins):

```
alfred.toml                           # repo root — edit all project toggles here
gothamFiles/.alfred/custom.user.toml  # gitignored personal overrides
```

Legacy `gothamFiles/.alfred/custom.toml` is read only if still present (lowest priority) — delete on upgrade.

Install seeds **`alfred.toml`** from `templates/alfred.toml.stub` (missing keys merged on re-install).

| Key | Effect |
|-----|--------|
| `e2e_required = false` | E2E sub-step 2.5 off by default; set `true` for web-app E2E — Alfred sets this in `alfred.toml`, never package.json scripts |
| `protect_alfred_infra = true` | **Default on** — Fox Lock denies edits (and shell mutations) to `.cursor/skills/alfred`, hooks, `scripts/alfred-*`, etc. — including bat-signal/nano. Edit **`alfred.toml`**, **`project-status.yml`**, or **`gothamFiles/`** instead. Running `node scripts/alfred-*.mjs` remains allowed. Set `false` only as Bruce-approved nuclear escape |
| `enforcement = "soft"\|"strict"` | Gate exit behaviour |
| `feature_loop_gate = "mandatory"\|"soft"` | Full Gatekeeper on yaml edits in feature_loop (default mandatory) |
| `smoke_required = true` | Demo blocked without smoke pass |
| `skip_observability_lite = true` | Explicit opt-out — 3.5 skipped for lite/bat-signal; Alfred logs reason in notes[] |
| `voice = "terse"\|"receipt"` | voice-economy default |
| `staging_demo = true` | Demo blocked until Alfred confirms app deployed to staging URL and smoke passes |
| `converge_required = true` | `--converge` FAIL blocks demo (default true; bat-signal exempt) |
| `impeccable_required = true` | Load Impeccable on UI steps; design-gate requires `/impeccable audit` + critique stamps (default true; auto-off for api/cli/library) |
| `design_sweep_reference_screens = 2` | L3 sweep: how many reference screens before direction demo (`design-sweep.md`) |
| `design_sweep_checkpoint_every = 3` | L3 sweep: pause propagate every N screens; state in `gothamFiles/.gate/design-sweep.json` |
| `post_ship_requires_solstice = true` | Block `post_ship` without PRODUCTION-READINESS.md + solstice_report; critical gaps need fix or `risk_accepted: true` |
| `runtime_proof_required = false` | When true: verify expects soak/parallel/race evidence in verify-last.json. **Auto-escalates to `true`** regardless of this key when a feature's PRD/ARCHITECTURE mentions payments, booking/inventory (double-spend risk), rate limiting, distributed locks, or concurrent-write endpoints on shared state — Alfred cannot opt out of concurrency evidence for these, only Bruce can via `risk_accepted: true` logged in `notes[]` |
| `wave_executor = true` | Fresh Task per FN-tasks.json entry on sub-steps 2–4 |
| `change_folders = true` | Auto `gothamFiles/changes/` on RETROFIT / bat-signal / gotham-lite |
| `robin_worktrees = true` | Isolated git worktree when Robin auto-dispatches |
| `superpowers_strict = true` | Load Superpowers TDD + verification skills on sub-steps 2–3 (default true for gotham/oracle) |

Bruce never edits these unless he asks — Alfred/Fox load automatically.

---

## Alfred ↔ Fox voice

| Alfred says | Meaning |
|-------------|---------|
| *I've asked Fox to verify the build.* | Running gate + verify |
| *Fox reports the cave is sound.* | PASS |
| *Fox has concerns — [one line].* | CONCERNS — Alfred fixes or asks |
| *Fox mapped the existing codebase.* | PROJECT-CONTEXT generated |
| *I cannot approve without green tests — Fox confirms they are not.* | Block demo |

Fox never speaks to Bruce directly.


---

## Team mode commands

```bash
# Identify current developer from git config user.name + user.email
node scripts/alfred-fox.mjs --who

# Show full team assignment table (feature → owner → status)
node scripts/alfred-fox.mjs --team-status

# Check for conflict zone violations before sub-step verify
node scripts/alfred-fox.mjs --conflict-check --feature FN

# Detect unresolved handoffs in OPEN_QUESTIONS.md
node scripts/alfred-fox.mjs --handoffs
```

| Command | Trigger | Bruce sees |
|---------|---------|------------|
| `--who` | Every orient when `team.mode: team` (silent) | `current_developer` written to preflight.json |
| `--team-status` | On *"team status"* / *"who owns what"* request | Assignment table |
| `--conflict-check` | Before every sub-step verify in team mode | Silent unless conflict zone violation found |
| `--handoffs` | Every orient when OPEN_QUESTIONS.md contains `[Handoff]` entries | One-line per pending handoff |

---

## New gate commands (gaps 1-19 wiring)

```bash
# SAST scan (sub-steps 3 + 4 verify)
node scripts/alfred-fox.mjs --sast --feature FN

# Automated accessibility check (sub-step 4 verify, web profiles)
node scripts/alfred-fox.mjs --a11y --feature FN --route /FN-route

# Performance regression check (--converge, F2+)
node scripts/alfred-fox.mjs --perf-regression --feature FN

# RETROFIT dependency audit (intake, before feature_loop)
node scripts/alfred-fox.mjs --dependency-audit

# Contradiction scan (concerns-capture turn)
node scripts/alfred-fox.mjs --contradiction-scan --new-declaration "text"

# Skill version staleness check (orient, manifest curated_at > 30 days)
node scripts/alfred-fox.mjs --skill-versions

# Repo-wide secret scan (cave inspection + before any commit)
node scripts/alfred-fox.mjs --secret-scan [--fix]

# Dependency license compliance (with --dependency-audit and RETROFIT intake)
node scripts/alfred-fox.mjs --license-check
```

**When Alfred delegates each:**

| Command | Trigger | Bruce sees |
|---------|---------|------------|
| `--sast` | After sub-steps 3 + 4 verify | Receipt: `SAST: [N] findings fixed` or `clean` |
| `--a11y` | After sub-step 4 verify (web profiles, WCAG != none) | Receipt: `a11y: [N] violations fixed` or `clean` |
| `--perf-regression` | During `--converge` before demo (F2+, baseline exists) | Receipt: `Perf: bundle +N%, p95 +N%` or `clean` |
| `--dependency-audit` | RETROFIT STEP 1.5, automatic | Receipt: `Dependency audit: [N] CVEs -- [severity]` |
| `--contradiction-scan` | Every concerns-capture turn with a new declaration | Silent unless contradiction found |
| `--skill-versions` | Orient when `curated_at` > 30 days | One-line CONCERNS if major update available |
| `--secret-scan` | Cave inspection + before every commit (tier 3) | Silent unless a real secret is found |
| `--license-check` | With `--dependency-audit`, RETROFIT intake, and cave inspection | Receipt: `Licenses: clean` or `[N] conflicts` |
