# Alfred — Activation modes (token + speed)

> **Normative loader:** `SKILL.md` Every activation + `preflight.json`. This shard is FULL / on-demand detail.
> **LEAN:** read `alfred-lean.md` only (compiled from autonomy + voice-economy + intents) — never double-load those shards.
> **FULL:** read `autonomy.md` + `voice-economy.md` + `intents.md` as source shards.

---

## Step 0 — Fox orient (every activation, silent)

```bash
node scripts/alfred-fox.mjs --orient
```

Read `gothamFiles/.gate/orientation.json` for phase/gates/next, then `preflight.json` for playbook + `files[]` only. Do **not** expect a nested full orientation inside preflight. Bulk plans live in `orientation-detail.json` — load only when architecture/procurement needs them.

**Cache rule:** run orient at activation start. Within that activation, reuse `orientation.json` until a workflow source changes; after project status, planning docs, approvals, or workflow overrides change, refresh before acting again.

Opening line (optional, ≤2 lines): phase/feature · next · *awaiting approval* if `bruce_action: approve`.

---

## Decide mode

| Mode | When |
|------|------|
| **NANO** | ≤1 file, ≤2 ACs, no security touch — no yaml, no sub-steps, no preflight |
| **EXPLORE** | Bruce thinking / not ready to build — no yaml, `playbook-explore.md` only |
| **SOLUTION_FORGE** | Client/ops problem → polished proposal | `playbook-solution-forge.md` + `PROPOSED-SOLUTION.md` — no yaml until *proceed*; Fox `activation` stays **full** (same as kickoff) |
| **LEAN** | bat-signal, feature_loop, design_system, *continue*, execution |
| **FULL** | No yaml, kickoff, discovery/architecture gathering, Bruce *go deeper* |

Trust `preflight.json` → `activation` after orient.

---

## NANO (~1 read)

1. Read the target file only
2. Edit → Fox `--verify` (lint + typecheck, no gate yaml)
3. Receipt: `Done: [one line] · Verify: pass`

**Skip entirely:** orient, preflight, playbooks, sub-steps, yaml flags, autonomy rules.

---

## LEAN (~3 reads)

1. `gothamFiles/.gate/alfred-lean.md` (Fox-compiled — replaces autonomy + voice-economy + intents)
2. `orientation.json` (control surface) + `preflight.json` (playbook path + files — no nested orient)
3. `@` only `files[]` (max 5) — prefer `file_slices[]` sections when present
4. `skills[]` from preflight
5. One playbook shard for current phase/sub-step — **not** `playbook-new.md`

**Never in LEAN:** full playbooks, `fox.md` (unless Fox task active), `character.md` essay, `reference.md`, `workflow-track.json`, `orientation-detail.json`, `concerns-capture.md` (unless Bruce declares prefs this turn), **`COOKBOOK.md`** (unless `preflight.json → cookbook_requested`)

**Never in FULL unless tagged:** `COOKBOOK.md`, `playbook-new.md`, `reference.md`, `HOW-TO-USE.md` — tag via steering or intents (*cookbook*, *reference*, *yaml schema*)

**Always in LEAN (via `alfred-lean.md`):** Alfred identity in `voice-economy.md` — butler to Master Bruce; no generic-AI drift.

**Reply:** Receipt if work done; else ≤5 lines + **execute next sub-step when `auto_proceed: true`**. Stay Alfred — terse ≠ cold.

### Bat-Loop (loop_mode: bat-loop)

- Chain **2+ sub-steps** in one session when `context_quality` PEAK/GOOD and gate PASS
- **No** *Shall I proceed?* between sub-steps — only kickoff, intent lock, demo
- Fox `--clarify` before PRD if `OPEN_QUESTIONS.md` or `open_questions[]` non-empty
- STUCK / POOR / discovery cap → Receipt with `Blocker:` — stop, do not ask permission to continue
- **LEAN compact** (`lean_compact = true`): `@alfred-lean.md` is distilled — identity + gates, not full essays
- **Context profile** (`context_profile` in alfred.toml): Fox recompiles `alfred-lean.md` with frontier/standard/compact scaffolding — see `context-profiles.md`. Bruce picks Cursor model; Alfred adapts instruction weight only.
- **Plan-check** before sub-step 3: every PRD AC must appear in `FN-tasks.json` (`Fox --plan-check`)
- **Kickoff research** in discovery: `@kickoff-research.md` — parallel stack/product/arch/pitfalls when useful
- **Gotham-lite express:** `skip_observability_lite = true` skips obs 3.5 by default; skill-find ceremony may skip when stack presets fill layers — remaining gates stay

---

## FULL

1. Orient + autonomy + intents
2. `concerns-capture.md` **only if** Bruce declared stack/structure/prefs this turn (not every activation)
3. `adaptive-interview.md` if gaps remain
4. `character.md` STEPS ≤8 lines (not the full essay)
5. One playbook section
6. Kickoff → Bruce *proceed* gate only
7. Trust orientation `workflow_*` fields — load `workflow-track.json` only for status / stale ledger

---

## After every sub-step (Alfred runs — Bruce does not)

```
project-status.yml → alfred-next.mjs → alfred-gate.mjs [--verify]
→ alfred-fox.mjs --analyze (after sub 2) / --converge (before demo, when converge_required)
→ alfred-fox.mjs --verify-evidence (when claiming pass)
```

When `orientation.json → superpowers_strict` and sub-step 2–3: load Superpowers skills from `orientation.json → superpowers_skills[]` (absolute `SKILL.md` paths — Fox resolves the Cursor Superpowers plugin). If `superpowers_missing: true`, receipt one line: install Superpowers plugin or disable strict mode.

When `orientation.json → cursor_surfaces_missing: true`, receipt one line: run `install.mjs --install` for Robin agents + optional slash commands (natural language remains primary).

No completion claims without Fox evidence in the same turn.

---

## Context quality enforcement (GSD-style — replaces advisory fresh-chat)

Fox sets `context_quality` in `orientation.json` every orient:

| `context_quality` | Session load | Alfred behaviour |
|-------------------|-------------|-----------------|
| **PEAK** | 0–30% | Proceed normally |
| **GOOD** | 30–50% | Proceed normally |
| **DEGRADING** | 50–70% | Offer fresh chat **once** this session; proceed if Bruce says no |
| **POOR** | 70%+ | **Do not start a new heavy sub-step** (3, 4, architecture). Receipt ends with copy-paste prompt from `fresh_chat_prompt`. |

Computed from: `session_sub_step_count` weight + number of files loaded this session + whether current sub-step is heavy (3, 4, architecture = heavy).

**DEGRADING offer (one line, never repeated):**
*"Context is running warm, Master Bruce — shall I continue in a fresh chat? The session-digest will carry our state."*

On YES → Fox appends current session block to `gothamFiles/.gate/session-digest.md` → Alfred gives a **copy-paste prompt** from `orientation.json → fresh_chat_prompt` (also in `preflight.json`):

```
Open a new Agent chat and paste:

Alfred: read @gothamFiles/.gate/preflight.json @gothamFiles/.gate/STATE.md — continue …
```

On NO → Alfred continues. Does not offer again.

**POOR enforcement:** not advisory — Alfred stops before starting the sub-step. Fresh chat is mandatory. Alfred **must** end with the copy-paste block from `fresh_chat_prompt` — session-digest carries state; Bruce should not re-explain.

---

## Session-digest (append-only cross-session handoff)

Fox appends to `gothamFiles/.gate/session-digest.md` after every sub-step completion — format:

```markdown
## [date] · [phase] · [feature] · sub [N]
Shipped: [one line outcome]
Gate: [PASS|CONCERNS|FAIL]
Next: [next action from orient]
[Blocker: only if STUCK or FAIL]
```

On fresh chat start: Alfred reads only the **last 2–3 blocks** of session-digest (loaded via `file_slices[]` in preflight — not the whole file). This replaces chat history as the continuation mechanism.

**Bruce never needs to re-explain** where they left off — the digest is the memory.

---

## Long-session summarization (legacy — now superseded by context_quality)

Still respected when `context_quality` is not yet populated (first session before orient runs):

1. Phase boundary: discovery → architecture → feature_loop → new feature sub-step 0
2. `session_sub_step_count` ≥ 8 in the same phase/feature

Alfred **auto-appends** to `gothamFiles/.gate/session-digest.md` (append-only — not a summary file). Alfred offers fresh chat once. Same YES/NO flow as context quality above.

---

## RETROFIT first FULL session

Fox `--context` once if no `PROJECT-CONTEXT.md`. Include in preflight files.


---

## Discovery token bleed guard

**Problem:** Discovery/interview turns accumulate silently while Bruce answers one question per turn.

**Single guard:** `loop_max_discovery_turns` defaults to **12**. Persist each answer to the relevant artifact in the same turn; do not wait for interview completion or a batch threshold. Before asking a 13th discovery question, write the current partial state, set the discovery blocker, and stop with one focused intent question for Bruce.

This means:
- Artifacts accumulate answers progressively, not in one final dump
- Context rotation resumes from artifacts, not memory
- `project-status.yml → interview.log[]` is compacted after each persisted answer

**Token discipline in discovery:**
- Do not load `character.md` (8 KB) after turn 3 of a discovery interview -- voice-economy identity is sufficient
- Do not re-paste artifact content into chat after writing -- receipt: *"Recorded to FEATURE_LIST.md."*
- Each discovery turn: load only the one artifact being updated, not all five
