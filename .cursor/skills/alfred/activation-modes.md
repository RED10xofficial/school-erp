# Alfred — Activation modes (token + speed)

> Read **with `autonomy.md` + `voice-economy.md`** before anything else.

---

## Step 0 — Fox orient (once per session, silent)

```bash
node scripts/alfred-fox.mjs --orient
```

Read `gothamFiles/.gate/orientation.json` + `preflight.json`. Alfred uses this to **act** — not to lecture Bruce.

**Cache rule:** orientation.json is valid for the entire session unless `project-status.yml` changes. Alfred re-runs orient only after a yaml write or on explicit *"what's next?"* — not on every turn.

Opening line (optional, ≤2 lines): phase/feature · next · *awaiting approval* if `bruce_action: approve`.

---

## Decide mode

| Mode | When |
|------|------|
| **NANO** | ≤1 file, ≤2 ACs, no security touch — no yaml, no sub-steps, no preflight |
| **EXPLORE** | Bruce thinking / not ready to build — no yaml, `playbook-explore.md` only |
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
2. `orientation.json` + `preflight.json` → load `playbook` shard only
3. `@` only `files[]` (max 5) — prefer `file_slices[]` sections when present
4. `skills[]` from preflight
5. One playbook shard for current phase/sub-step — **not** `playbook-new.md`

**Never in LEAN:** full playbooks, `fox.md` (unless Fox task active), `character.md` essay, `reference.md`

**Always in LEAN (via `alfred-lean.md`):** Alfred identity in `voice-economy.md` — butler to Master Bruce; no generic-AI drift.

**Reply:** Receipt if work done; else ≤5 lines + **execute next sub-step when `auto_proceed: true`**. Stay Alfred — terse ≠ cold.

### Bat-Loop (loop_mode: bat-loop)

- Chain **2+ sub-steps** in one session when `context_quality` PEAK/GOOD and gate PASS
- **No** *Shall I proceed?* between sub-steps — only kickoff, intent lock, demo
- Fox `--clarify` before PRD if `OPEN_QUESTIONS.md` or `open_questions[]` non-empty
- STUCK / POOR / discovery cap → Receipt with `Blocker:` — stop, do not ask permission to continue
- **LEAN compact** (`lean_compact = true`): `@alfred-lean.md` is distilled — identity + gates, not full essays
- **Plan-check** before sub-step 3: every PRD AC must appear in `FN-tasks.json` (`Fox --plan-check`)
- **Kickoff research** in discovery: `@kickoff-research.md` — parallel stack/product/arch/pitfalls when useful
- **Gotham-lite express:** skip obs 3.5 + skill-find ceremony when stack presets fill layers — gates stay

---

## FULL

1. Orient + autonomy + intents
2. `concerns-capture.md` if declarations
3. `adaptive-interview.md` if gaps remain
4. `character.md` STEPS ≤8 lines
5. One playbook section
6. Kickoff → Bruce *proceed* gate only

---

## After every sub-step (Alfred runs — Bruce does not)

```
project-status.yml → alfred-next.mjs → alfred-gate.mjs [--verify]
→ alfred-fox.mjs --analyze (after sub 2) / --converge (before demo, when converge_required)
→ alfred-fox.mjs --verify-evidence (when claiming pass)
```

When `orientation.json → superpowers_strict` and sub-step 2–3: load Superpowers `verification-before-completion` + `test-driven-development` skills.

No completion claims without Fox evidence in the same turn.

---

## Context quality enforcement (GSD-style — replaces advisory fresh-chat)

Fox sets `context_quality` in `orientation.json` every orient:

| `context_quality` | Session load | Alfred behaviour |
|-------------------|-------------|-----------------|
| **PEAK** | 0–30% | Proceed normally |
| **GOOD** | 30–50% | Proceed normally |
| **DEGRADING** | 50–70% | Offer fresh chat **once** this session; proceed if Bruce says no |
| **POOR** | 70%+ | **Do not start a new heavy sub-step** (3, 4, architecture). Receipt: `Blocker: context saturated — open fresh chat, say "Alfred".` |

Computed from: `session_sub_step_count` weight + number of files loaded this session + whether current sub-step is heavy (3, 4, architecture = heavy).

**DEGRADING offer (one line, never repeated):**
*"Context is running warm, Master Bruce — shall I continue in a fresh chat? The session-digest will carry our state."*

On YES → Fox appends current session block to `gothamFiles/.gate/session-digest.md` → Alfred says: *"Open a new chat, say 'Alfred' — the digest carries our state."*
On NO → Alfred continues. Does not offer again.

**POOR enforcement:** not advisory — Alfred stops before starting the sub-step. Fresh chat is mandatory. Session-digest is always current (appended after every sub-step), so the handoff is seamless.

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

**Problem:** Discovery/interview turns accumulate silently -- Bruce answers one question per turn, each turn reloads context. In a 12-question interview, session_sub_step_count grows but context_quality may not yet trigger because no "heavy" sub-step was detected.

**Fix -- discovery-specific token guard:**

| Discovery turn count | Action |
|----------------------|--------|
| 1-4 turns | Normal |
| 5 turns | Fox appends a digest block: `## [date] · discovery · turn [N] · partial` -- answers captured so far written to their artifacts immediately |
| 8 turns | Alfred writes all answers captured so far to artifacts (FEATURE_LIST, NFR, CONSTRAINTS, OPEN_QUESTIONS) **even if interview not yet complete** -- then starts fresh |
| 10 turns (hard cap) | Alfred says: *"We have reached ten turns in discovery, Master Bruce. I am writing what I have to the artifacts now. Open a fresh chat and say Alfred to continue -- the session-digest will carry our state."* |

**Write-early rule (no waiting for "interview complete"):**
After every 3 Q&A turns, Alfred writes the answers received so far to the correct artifacts. This means:
- Artifacts accumulate answers progressively -- not in one final dump
- If context rotates mid-interview: the next session resumes from artifacts (not from memory)
- Interview log in `project-status.yml → interview.log[]` is cleared after each batch write

**Token discipline in discovery:**
- Do not load `character.md` (8 KB) after turn 3 of a discovery interview -- voice-economy identity is sufficient
- Do not re-paste artifact content into chat after writing -- receipt: *"Recorded to FEATURE_LIST.md."*
- Each discovery turn: load only the one artifact being updated, not all five
