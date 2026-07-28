# Alfred — Vicki Vale (optional research)

> Discovery optional step — **landscape research** before FEATURE_LIST.
> Alfred briefs Vicki; Bruce answers gaps **one question at a time**; Alfred synthesises.

---

## When Alfred offers (once)

After kickoff *proceed*, when brief lacks users/market context or domain is unfamiliar.

**Alfred says:**
*"If I may, Master Bruce — the idea has merit but the ground is unmapped. Shall I ask Vicki to investigate before we lock the feature list?"*

| Bruce | Alfred |
|-------|--------|
| *yes* / *research* / *investigate* | Run this playbook → `phases.discovery.vicki_research: done` |
| *skip* / *no* | Fox `--workflow-override --step vicki_research --value skip` |
| *wait* | Pause |

Bruce may also pull anytime: *research this*, *what's out there*, *investigate the market*.

---

## Alfred does

1. Load this shard + Bruce's brief + `CONSTRAINTS.md` if present
2. Optional: Fox `--research` for stack / product / architecture / pitfalls lanes
3. Web search when needed (competitors, standards, regulatory hints)
4. Brief **Vicki Vale** (Task subagent or in-chat block labelled **Vicki Vale**):
   - Problem, users, proposed solution
   - What to investigate (market, incumbents, user jobs, risks)
5. Vicki returns research memo — Alfred synthesises ≤4 lines for Bruce
6. **UNKNOWN gaps** → Alfred asks Bruce **one question per turn** (Interview Protocol)
7. Persist answers same turn → update memo → re-brief Vicki only if needed
8. Write `gothamFiles/docs/RESEARCH.md` (Keep a Changelog style sections: Summary, Users, Landscape, Risks, Open questions)
9. Feed findings into `CONSTRAINTS.md`, `NFR.md`, and later FEATURE_LIST draft
10. Set `phases.discovery.vicki_research: done` in `project-status.yml`

---

## RESEARCH.md template

```markdown
# Research — [project name]

> Vicki Vale · [date] · Alfred synthesis

## Summary
[3–5 sentences]

## Users and jobs
- …

## Landscape / alternatives
- …

## Technical / regulatory notes
- …

## Implications for FEATURE_LIST
- …

## Open questions (for Bruce)
- …
```

Clear resolved items from Open questions when Bruce answers — move answers to CONSTRAINTS/NFR.

---

## Rules

| Do | Don't |
|----|-------|
| One question per turn to Bruce | Dump a questionnaire |
| Cite sources when web search used | Invent market facts |
| Offer Harper PRFAQ next if vision still narrative-heavy | Write FEATURE_LIST in this step |
| Skip when Bruce's brief already has users + market | Nag after *skip* |

Vicki never writes yaml or talks to Bruce directly — Alfred mediates (same as Barbara, Robins).

---

## Related

- `playbook-harper-row.md` — product brief / PRFAQ (optional, usually after Vicki)
- `playbook-discovery.md` — FEATURE_LIST after optional steps
- `session-flow.md` — pipeline order
- Fox `--research` — `fox.md`
