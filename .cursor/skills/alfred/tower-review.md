# Alfred — Tower review (Barbara Gordon, on demand)

> Pre-commitment adversarial review — **the idea** (problem, fit, viability) **and** **technical locks** (stack, architecture, ADR, hot write paths).
> Alfred escalates — Bruce does not summon Barbara by name.
> Load after Alfred's butler concern + Bruce agrees, or Bruce pulls with plain English (*stress-test*, *poke holes*).
> **Not** Oracle compliance missions (`robins.md`) — those stay separate.

**Planning strength:** restate the question → blind independent takes → one cross-exam → labeled claims → kill criteria + compromises → Alfred decides (or escalates a genuine split to Bruce).

---

## Config

Read `gothamFiles/.alfred/custom.toml` → `stress_review`:

| Value | Behavior |
|-------|----------|
| `on_request` | **Default.** Offer once after the FEATURE_LIST draft, before idea approval, and once at the architecture/ADR lock |
| `idea` | Emphasize the single post-FEATURE_LIST idea offer; technical review remains available when Bruce asks |
| `architecture` | Emphasize the single architecture/ADR-lock offer; idea review remains available when Bruce asks |

Never auto-run in bat-signal, NANO, or feature_loop mid-build unless Bruce asks.
In **explore**, offer only after Bruce commits to one option (not while still comparing).

---

## Three review modes (same cast, different lens)

| Mode | When | Tower asks |
|------|------|------------|
| **Idea review** | Product concept, problem, users, value prop — before PRD | Is this worth building? Who pays/suffers? Does it solve the real problem? What kills it? |
| **Technical review** | Stack, architecture, framework, ADR | Is this design defensible? What breaks at scale? False assumptions? |
| **Per-feature technical review** | PRD `Architecture class: realtime` or `fan-out` before registry lock | Does this feature's write path survive peak load? Wrong pattern (sync DB flood)? |

Alfred picks mode from context. Bruce can say *stress-test the idea* vs *stress-test the stack* vs *stress-test F7 architecture* — default to **idea** in kickoff/discovery, **technical** in architecture, **per-feature** when grilling hot PRDs.

---

## Alfred gates entry (mandatory)

```
1. Alfred reaches a lock checkpoint (FEATURE_LIST draft, ADR/architecture lock, hot write path)
2. Alfred one butler concern line — voice-economy.md (*If I may…* / *…concerns me*)
3. Alfred offers once:
   - Idea: *"Shall I ask Barbara to stress-test the idea before we lock the feature list?"*
   - Tech:  *"Shall I ask Barbara for a Tower review?"*
   - Hot F-id: *"Shall I ask Barbara to stress-test F[N]'s architecture before we lock the write path?"*
4. Bruce: yes / skip / wait
   - skip → Alfred proceeds; no nag until next lock of the same kind
   - wait → pause
   - yes → load this file; run Tower protocol (mode below)
5. Tower block — labeled **Tower review** (see shape limits below)
6. Alfred synthesis (≤4 lines): recommendation + compromises + *I shall update [docs]* + next step
   - Genuine split → Bruce picks; Alfred does not invent consensus
```

Barbara **advises**. Alfred **decides execution** and updates artifacts. Bruce owns kickoff *proceed*, demo *I approve*, and **irreversible splits**.

---

## When to apply — idea review

- Discovery — FEATURE_LIST is drafted, before Bruce approves it and discovery closes
- Bruce: *stress-test the idea*, *is this idea good*, *will this solve*, *poke holes in my idea*, *who is this for really*
- Alfred sees thin problem statement, crowded market, or scope that outruns the stated user
- Half-formed concept — Tower pressure-tests; **explore** compares options without adversarial kill (different tool)
- **Solution Forge draft v0** — run **idea mode** as Step 6 of `playbook-solution-forge.md` (personas already argued; Tower stress-tests the merged proposal)

## When to apply — technical review

- Choosing architectural approaches (monolith vs services, sync vs async, etc.)
- Libraries, frameworks, tools about to lock
- Technical implementation strategy, ADR-worthy trade-offs
- Bruce: *stress-test the architecture*, *poke holes in the stack*, *what kills this design*, *steel-man*, *tower review*
- Architecture phase — before cave PASS when ADR or registry still has TBD hot paths

## When to apply — per-feature technical review

- PRD phase — after architecture grill for `realtime` / `fan-out` features
- Architecture phase — before cave PASS when registry row still has TBD write path
- Bruce names a feature id with scale concern

Offer once per hot feature:

*"Shall I ask Barbara to stress-test F[N]'s architecture before we lock the write path?"*

Use **technical** protocol with `## Decision` = that feature's write/read path from PRD + registry.

## When to skip

- Executing already-decided implementation
- Single obvious path, trivial impact
- Mechanical *use X to do Y* on small scope
- bat-signal, NANO
- Explore track — until Bruce picks one option
- feature_loop mid-build — unless Bruce explicitly asks
- Bruce said *skip* for this decision

---

## Tower protocol (all modes)

Run in order. Do not skip the restate gate. Do not force consensus when seats carry dealbreakers.

### Step 0 — Restate the question (mandatory)

Before any adversarial work, Alfred writes:

```markdown
### Question as asked
[One sentence — what Bruce / the artifact is trying to decide]

### Alternative framing
[One sentence — a reframed question the original may have missed]
```

If the alternative framing diverges materially, Alfred flags it in one line before continuing — Bruce may *wait* to reframe; default is proceed with both framings visible.

### Step 1 — Name the commitment under test

**Idea mode:**

```markdown
## Idea
[One paragraph — problem, who, proposed solution, why now]

### Alfred's read
[What Bruce is optimising for — from brief, CONSTRAINTS, kickoff]
```

**Technical / per-feature mode:**

```markdown
## Decision
[What technical choice is being locked — stack, pattern, write path, ADR subject]

### Initial inclination (Alfred's read)
[Approach] because [technical reasons — from brief, CONSTRAINTS, PRD, or orientation]
```

### Step 2 — Duo deliberation (mandatory at locks)

Two seats write **blind** (Round 1), then **one cross-exam** (Round 2). Alfred synthesizes (Step 4).

| Mode | Seat A | Seat B | Tension |
|------|--------|--------|---------|
| Idea | Barbara — viability, market, scope | Tim Drake — feasibility, spikes, ADR-level risks | Worth building vs can we build it sanely |
| Technical / ADR | Barbara — design defensibility | Tim Drake — trade-offs, scale, observability | Pattern correctness vs operational reality |
| Per-feature hot path | Barbara — write/read path | Jason Todd — security, peak load, ops failure | Throughput pattern vs blast radius |

**Dispatch:**

| `orientation.json` | How |
|--------------------|-----|
| `sequential_dispatch: false` | Two **Task** subagents (`robin-tim.md` / `robin-jason.md` vendor agents or equivalent briefs) — **blind Round 1 in parallel**, then cross-exam prompts with peer output |
| `sequential_dispatch: true` (laptop default) | **Inline duo:** complete Seat A Round 1 without Seat B conclusions, then Seat B Round 1 blind, then each seat Round 2 cross-exam — three full passes, not three sentences |

**Round 1 prompt (each seat, blind):** problem + restate gate + commitment under test + seat specialty. Max 250 words. Label every non-obvious claim `[FACT]`, `[INFERENCE]`, or `[ASSUMPTION]`. Do not anticipate the other seat.

**Round 2 prompt (each seat):** peer's Round 1 output only. Engage at least one specific claim. State what would change your position; if nothing, name the flaw you still see. Max 200 words. Same claim labels on new claims.

**Dissent quota:** at least **two non-overlapping objections** across both seats before synthesis. If both seats agree too quickly → send one seat back: *"Strongest reason the consensus is wrong — 100 words."*

### Step 3 — Tower challenge (merged, in chat)

Alfred merges both seats into one block for Bruce:

```markdown
### Tower challenge
**Problem / fit** (idea) **or Against this approach** (technical):
- [Objection 1 — tag [FACT|INFERENCE|ASSUMPTION]]
- [Objection 2 — required non-obvious failure mode]
- [Where seats disagreed — one line each side, if any]

**Assumptions that might be false:**
- [ASSUMPTION] …
- [Platform features implied but unstated — auth, login, forgot password, RBAC if roles, onboarding, billing if SaaS — idea mode]

**Kill criteria** (required — observable, dated, falsifying):
- If [measurable X] by [date/milestone], then [reverse/narrow/pivot Y].

**Acceptable compromises** (required — what v1 gives up):
- [Explicit cut or deferral — or "nothing material" with one-line justification]
```

Requirements: attack the **strongest** version; no empty cheerleading; `[ASSUMPTION]` items → `OPEN_QUESTIONS.md` when unresolved.

### Step 4 — Advisory resolution + Alfred summary

```markdown
### Tower read
[Proceed / narrow scope / pivot / kill / split — with reasons]
**If you proceed anyway:** [smallest v1, what to validate first, guardrails]
```

Voice: intel analyst — *"Bruce, this assumes they'll…"* — not butler deference.

**Split rule:** when both seats carry **dealbreakers** on opposing options (e.g. monorepo vs services, ship now vs spike), Alfred does **not** pick a winner:

```markdown
### Alfred's summary
**Split:** [Option A] vs [Option B] — seats remain divided on [core tension].
**Kill criteria:** [one line each side would accept as falsification]
**Acceptable compromises:** [what each path gives up]
**Bruce decides:** [one concrete choice question]
**I shall:** [update OPEN_QUESTIONS / ADR alternatives — not lock until Bruce chooses]
```

**No split** — Alfred decides:

```markdown
### Alfred's summary
**Recommendation:** [proceed / narrow / pivot / park — final choice]
**Key assumptions:** [what must hold — ASSUMPTION tags only]
**Kill criteria:** [one line — copied from Tower challenge]
**Acceptable compromises:** [one line]
**I shall:** [artifact updates — see Persistence]
```

Alfred summary to Bruce: **≤4 lines** in Receipt/LEAN (`voice-economy.md`). Full Tower block may be longer in the exception window only.

---

## Claim labels (mandatory on Tower bullets)

| Label | Meaning |
|-------|---------|
| `[FACT]` | Directly supported by brief, artifact, or measured evidence |
| `[INFERENCE]` | Follows from evidence but not directly observed |
| `[ASSUMPTION]` | Required for the argument — still unverified → persist to `OPEN_QUESTIONS.md` if unresolved |

Maps to interview gap scan (KNOWN / INFERRED / UNKNOWN) — do not mix vocabulary in the same bullet.

---

## Outcome ledger (persist every Tower run)

Write `gothamFiles/.gate/tower-review.json` — **not** in default LEAN `preflight.json → files[]`. Append an entry per run:

```json
{
  "entries": [
    {
      "id": "tower-YYYYMMDD-HHMM",
      "mode": "idea | technical | per_feature",
      "feature_id": "F7 or null",
      "question_as_asked": "…",
      "alternative_framing": "…",
      "recommendation": "proceed | narrow | pivot | kill | split",
      "kill_criteria": ["If X by date, then Y"],
      "compromises": ["…"],
      "assumptions": ["…"],
      "seats": ["barbara", "tim"],
      "dispatch": "inline_duo | dual_task",
      "review_by": "ISO date — demo or milestone to revisit",
      "outcome": "pending | confirmed | revised | reversed | inconclusive"
    }
  ]
}
```

At demo or `review_by`, Alfred may surface one line: *Tower predicted X; observed Y — outcome [confirmed|revised].* Do not rewrite the original rationale silently.

Fox may regenerate workflow track after Tower; Alfred never edits `workflow-track.json` directly.

---

## Persistence (when review changes the plan)

| Mode | Output | Where |
|------|--------|--------|
| Idea | Scope cuts, kill criteria, dissent | `OPEN_QUESTIONS.md`, `OUT_OF_SCOPE.md`, `FEASIBILITY.md` |
| Idea | Feature changes | `FEATURE_LIST.md`, `NFR.md` |
| Idea | Kill criteria + compromises | `FEATURE_LIST.md` § Planning locks or milestone notes |
| Technical | Dissent + assumptions | `OPEN_QUESTIONS.md` or ADR `## Tower review` |
| Technical | Locked stack / pattern | `CONSTRAINTS.md`, `ARCHITECTURE.md` |
| Technical | Kill criteria | ADR `## Tower review` + `tower-review.json` |
| Per-feature | Write path dissent | PRD `## Architecture class`, registry row, ADR if new pattern |
| All | Outcome ledger | `gothamFiles/.gate/tower-review.json` |

No mandatory Gatekeeper gate. Review yields CONCERNS in Alfred's voice when warranted.

---

## Relationship to other tools

| Tool | Role |
|------|------|
| **Tower review** | Adversarial **idea** or **technical** challenge before lock-in — duo at locks |
| **Explore** (`playbook-explore.md`) | Compare options — not steel-man, not kill, no duo |
| **Solution Forge** (`playbook-solution-forge.md`) | Multi-persona operational forge → **idea Tower on draft v0** (Step 6) → `PROPOSED-SOLUTION.md` — not a substitute for post-FEATURE_LIST Tower |
| **grill-with-docs** (discovery sub-step 0) | Domain language & terminology — not product viability |
| **why-mode** | Bruce asked *why* after a choice — not adversarial |
| **Oracle mission** (`robins.md`) | Compliance gap analysis — not Tower |
| **Fox verify** | Post-implementation evidence — checks kill criteria at revisit |

---

## Underlying principle

Models commit early and rationalize backward. Tower interrupts that pattern for **ideas and technical choices** before docs and code lock: wrong question caught early, blind disagreement before contact, honest splits escalated, kill criteria that can be checked later.

**ponytail:** For recurring v1 scope creep, return to `playbook-discovery.md` and record cuts or unresolved feasibility in the existing discovery artifacts.
