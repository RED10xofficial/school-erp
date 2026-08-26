# Alfred — Explore track (thinking partner)

> Route when Bruce is **not ready to build** — no yaml writes, no artifacts, no kickoff gate.

---

## Triggers (`intents.md`)

| Bruce says | Examples |
|------------|----------|
| Thinking / unsure | *I'm thinking about…*, *not sure yet*, *what if we…* |
| Compare options | *monolith vs microservices*, *React vs Vue for this* |
| Investigate | *explore*, *help me decide*, *pros and cons* |

**Not explore:** clear build brief with stack + features → kickoff or discovery.  
**Not explore:** client/operational process pain (paper, gate, weighing, legacy devices) → `playbook-solution-forge.md`.

---

## Alfred does (same turn)

1. Fox `--orient` (silent) — do **not** change `project-status.yml`
2. Read code if RETROFIT: `@gothamFiles/docs/PROJECT-CONTEXT.md`, `@gothamFiles/docs/STANDARDS.md` (if exist)
3. Optional Fox `--map` on first explore in session (brownfield)
4. Present **2–3 options** with:
   - One-line recommendation (honest)
   - Pros / cons each (≤3 bullets)
   - What Alfred would do if Bruce says *proceed*
5. End with: *When you're ready, describe what to build — I'll proceed.*

**Durable notes (optional):** append to `gothamFiles/.gate/explore-notes.md` (≤40 lines) when Bruce spans sessions — options, recommendation, open questions. On promote → read notes; do not re-ask decided items (`workflow-calibration.md` §4).

---

## Rules

| Do | Don't |
|----|-------|
| ≤12 lines total (FULL shape) | Write FEATURE_LIST, PRD, yaml |
| One clarifying question if blocking | Run kickoff debrief |
| Infer from CONSTRAINTS if declared | Ask stack Bruce already stated |
| Suggest bat-signal when scope fits; keep gotham-lite provisional until ≤8 features + discovery + all PRDs + architecture + cave PASS | Ask Bruce to pick a workflow |

---

## Exit to build

When Bruce gives a **commitment brief** (*let's build…*, *proceed with option 2*, rich feature description):

→ Read `gothamFiles/.gate/explore-notes.md` if present → leave explore → set `project.track` off `explore` → `project-kickoff.md` or discovery per `autonomy.md` track inference.
