# Alfred — Solution Forge (Tower-powered problem → system)

> Route when Bruce describes a **client or operational problem** and needs a **polished software proposal** — not a quick option compare (`playbook-explore.md`) and not full discovery yet.
> Multi-persona stress-test (operational actors + Alfred cast) → Tower challenge on draft v0 → **`PROPOSED-SOLUTION.md`**.

---

## Prerequisites

**Requires Alfred installed** in the target project (`gothamFiles/` exists — *Alfred ready* / `deploy.mjs`). Without install, Alfred delivers the forge in chat only and tells Bruce to install before persisting `PROPOSED-SOLUTION.md`.

**Track:** `solution-forge` — **no** `project-status.yml` writes until Bruce says *proceed* / *let's build* (same as `explore`).

---

| Bruce says | Examples |
|------------|----------|
| Client / ops problem | *My client has an issue…*, *they use paper at the gate…*, *weighing device has no search…* |
| Solution request | *Suggest a better system*, *what software would fix this*, *design a solution* |
| Explicit pull | *solution forge*, *forge a solution*, *stress-test this operation*, *analyze this problem* |
| Re-run | *re-forge* / *run solution forge again* — overwrite `PROPOSED-SOLUTION.md` after Bruce confirms |

**Not Solution Forge:**

| Signal | Route |
|--------|-------|
| *thinking*, *pros and cons*, *X vs Y*, *monolith vs microservices* | `playbook-explore.md` — ≤12 lines, no MD deliverable |
| *forge the idea*, *PRFAQ*, *working backwards* | `playbook-harper-row.md` — narrative product brief |
| Clear build brief + stack + features + *proceed* | kickoff → discovery |
| *stress-test* / *poke holes* on **existing** FEATURE_LIST or arch lock | `tower-review.md` |

**Disambiguation:** long **operational** narrative (actors, paper, devices, manual steps, audit pain) → **Solution Forge**. Abstract **technology** comparison → **explore**.

---

## Alfred does (mandatory deliverable)

1. Fox `--orient` (silent) — **do not** change `project-status.yml`
2. Run **Solution Forge protocol** (below) — chat may show persona headers; full detail goes to disk
3. Write **`gothamFiles/docs/PROPOSED-SOLUTION.md`** (template below) — **required every run**
4. Append unresolved `[ASSUMPTION]` items to **`gothamFiles/docs/OPEN_QUESTIONS.md`** (create if missing)
5. Write **`gothamFiles/.gate/solution-forge.json`** — outcome ledger (append entry)
6. Chat summary to Bruce: **≤4 lines** (`voice-economy.md`) + path to `PROPOSED-SOLUTION.md`
7. End with: *When you're ready to build from section 8, say **proceed** — I'll run kickoff or discovery.*

**Optional session notes:** `gothamFiles/.gate/solution-forge-notes.md` (≤60 lines) when Bruce spans sessions — partial personas, open fights. On promote → read notes; do not re-ask resolved tensions (`workflow-calibration.md` §4b).

---

## Rules

| Do | Don't |
|----|-------|
| Derive **operational personas** from as-is actors | Use generic "user" without role |
| Blind Round 1 → cross-exam → dissent quota (≥2 objections) | Skip personas to save tokens |
| Run **Tower idea mode** on draft v0 (Step 6) | Replace Tower with a single Alfred paragraph |
| Label claims `[FACT]` / `[INFERENCE]` / `[ASSUMPTION]` | Invent ERP/API integrations without flagging ASSUMPTION |
| One gap question if blocking (AskQuestion when 2–5 options) | Run kickoff debrief or FEATURE_LIST in same turn |
| Promote to build only when Bruce commits | Auto-start discovery |

---

## Solution Forge protocol (7 steps)

Run in order. Do not skip restate or dissent quota.

### Step 0 — Restate (`tower-review.md` Step 0)

```markdown
### Question as asked
[One sentence]

### Alternative framing
[One sentence — reframed problem the original may have missed]
```

If reframing diverges materially → one Alfred concern line; Bruce may *wait* to reframe.

### Step 1 — As-is process map

| Step | Actor | Action | Pain |
|------|-------|--------|------|
| … | … | … | … |

### Step 2 — Persona roster

**Rule:** every **actor** in the as-is map gets an operational seat. Add **1–2 Alfred cast** seats for product/feasibility tension.

| Seat type | Examples | Lens |
|-----------|----------|------|
| **Operational** | Gate security, weighbridge operator, supervisor, driver, clerk | What fails for me; non-negotiables; rejection triggers |
| **Cast — UX** | Stephanie Brown | Low literacy, gloves/outdoor, minimal steps, training |
| **Cast — feasibility** | Tim Drake | Hardware, LAN/offline, phased rollout, spikes |
| **Cast — scope** | Barbara Gordon | v1 cuts, kill criteria, scope creep |

Typical roster: **3–5 operational + Stephanie + Tim + Barbara** (7 max unless domain demands more).

### Step 3 — Round 1 (blind, per persona)

Each seat — max ~250 words, **does not** read other seats yet:

1. What fails for **me** today?
2. What must the **new system** guarantee for **me**?
3. What would make me **reject** it?

Mandatory claim labels on non-obvious bullets.

**Example (gate security):**

> `[ASSUMPTION]` Staff will not reliably use personal smartphones.  
> **Requires:** fixed gate terminal or supervisor-assisted capture; ≤3 required fields at gate.

### Step 4 — Round 2 (cross-exam)

Each persona receives **one peer's** Round 1 output:

- Engage at least one specific claim
- Propose a **mitigation**, not only objection
- Unresolved `[ASSUMPTION]` → `OPEN_QUESTIONS.md`

**Dissent quota:** ≥ **two non-overlapping objections** across all seats before Step 5. If consensus too fast → one seat: *"Strongest reason this still fails in production — 100 words."*

### Step 5 — Alfred draft v0 solution

Merge persona non-negotiables into internal sketch:

- Core workflow (numbered steps)
- Surfaces (gate kiosk, operator UI, admin, …)
- Conceptual entities (`Trip`, `Weighment`, `AuditLog`, …)
- v1 vs deferred
- Explicit resolutions to persona fights (e.g. **kiosk not mobile**)

Not yet the final MD — internal merge only.

### Step 6 — Tower challenge on v0

Load **`tower-review.md` idea mode** on **draft v0** (not the raw problem):

- Restate commitment under test
- Barbara + Tim duo (blind → cross-exam) — same dispatch rules as Tower
- Kill criteria (observable, dated)
- Acceptable v1 compromises
- Split → Bruce decides; else Alfred proceeds to Step 7

Append Tower outcome to `solution-forge.json` and `PROPOSED-SOLUTION.md` §6.

### Step 7 — Polish → `PROPOSED-SOLUTION.md`

Write full file from template below. Chat: Alfred summary ≤4 lines only.

---

## Persona dispatch

| `orientation.json → sequential_dispatch` | How |
|------------------------------------------|-----|
| `false` | Optional Task subagents per operational persona (parallel Round 1) |
| `true` (laptop default) | **Inline multi-persona** — full pass per seat label (`### Seat: Gate security`) — blind R1, then cross-exam; then Barbara + Tim for Step 6 |

Operational personas are **voiced inline** at v1 — no vendor agent files required.

---

## `PROPOSED-SOLUTION.md` template

```markdown
# Proposed solution — [Client / domain name]

> Solution Forge · [ISO date] · personas: [comma-separated seats]

## 1. Problem restatement

### Question as asked
…

### Reframed problem
…

## 2. As-is process

| Step | Actor | Action | Pain |
|------|-------|--------|------|
| … | … | … | … |

## 3. Persona stress-test (summary)

### [Operational persona name]
- **Fails today:** …
- **Requires:** …
- **Would reject if:** …

### [Repeat per persona — operational + cast summary]

### Cross-exam resolutions

| Tension | Personas | Resolution |
|---------|----------|------------|
| … | … | … |

## 4. Proposed system

### One-liner
…

### Core workflow
1. …
2. …

### Surfaces

| Surface | User | Key capabilities |
|---------|------|------------------|
| … | … | … |

### Data model (conceptual)
- **Entity** — fields, relationships (plain language)

### Integrations

| System | v1 | Later |
|--------|-----|-------|
| … | … | … |

## 5. Non-functional requirements
- Offline / connectivity: …
- Audit / compliance: …
- Performance / scale: …

## 6. Tower read (stress-test on proposal)

### Kill criteria
- If [measurable X] by [date/milestone], then [narrow / pivot Y]

### Acceptable v1 compromises
- …

### Assumptions still open
- [ASSUMPTION] … → see OPEN_QUESTIONS.md

## 7. Recommendation

**Proceed with:** [named approach]  
**Validate first:** [pilot / spike / site visit]  
**Do not build yet:** …

## 8. Implied capabilities (for discovery)

- F2 …
- F3 …

> Bruce *proceed* → Alfred reads §8 → `project-kickoff.md` or `playbook-discovery.md` (FEATURE_LIST pass). F1 remains foundation per discovery rules.
```

---

## `solution-forge.json` ledger

Append one entry per run to `gothamFiles/.gate/solution-forge.json`:

```json
{
  "entries": [
    {
      "id": "forge-YYYYMMDD-HHMM",
      "question_as_asked": "…",
      "alternative_framing": "…",
      "personas": ["gate_security", "weighbridge_operator", "supervisor", "stephanie", "tim", "barbara"],
      "recommendation": "proceed | narrow | pivot | split",
      "kill_criteria": ["If X by date, then Y"],
      "compromises": ["…"],
      "assumptions": ["…"],
      "tower_mode": "idea",
      "tower_recommendation": "proceed | narrow | pivot | kill | split",
      "deliverable": "gothamFiles/docs/PROPOSED-SOLUTION.md",
      "review_by": "ISO date or null",
      "outcome": "pending"
    }
  ]
}
```

---

## Exit to build

When Bruce gives a **commitment brief** (*proceed*, *let's build this*, *start discovery from the proposal*):

1. Read `PROPOSED-SOLUTION.md` §8 + `solution-forge-notes.md` if present
2. Leave `solution-forge` track → `project-kickoff.md` or discovery per `autonomy.md`
3. Seed `FEATURE_LIST.md` from §8 — do not re-run persona rounds unless Bruce asks *re-forge*

---

## Relationship to other tools

| Tool | Role |
|------|------|
| **Solution Forge** (this file) | Operational problem → multi-persona forge → **PROPOSED-SOLUTION.md** |
| **Tower review** | Adversarial pass on **draft v0** inside Solution Forge (Step 6) **and** post-FEATURE_LIST / arch locks |
| **Explore** | Short option compare — no persona forge, no MD deliverable |
| **Harper Row** | Working Backwards PRFAQ — narrative, not ops persona stress-test |
| **Discovery** | FEATURE_LIST + NFR after Bruce *proceed* |

---

## Underlying principle

Operational problems hide in handoffs, literacy, and device constraints — not in missing CRUD. Solution Forge forces **each actor to argue their lane** before Alfred proposes software, then **Tower** pressure-tests the proposal so Bruce receives a defensible system design on disk — not a single-model guess.
