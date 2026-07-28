# Alfred — Harper Row (optional product brief + PRFAQ)

> Discovery optional step — **Working Backwards** narrative before FEATURE_LIST.
> Alfred briefs Harper; Bruce answers gaps **one question at a time**; Alfred synthesises.

---

## When Alfred offers (once)

After kickoff (and usually after Vicki if research ran), when vision is narrative-heavy but not yet structured into features.

**Alfred says:**
*"Master Bruce, the vision is clear but not yet forged into a brief the team can build from. Shall I ask Harper to draft a product brief and PRFAQ before we name features?"*

| Bruce | Alfred |
|-------|--------|
| *yes* / *PRFAQ* / *product brief* / *working backwards* | Run this playbook → `phases.discovery.harper_prfaq: done` |
| *skip* / *no* | Fox `--workflow-override --step harper_prfaq --value skip` |
| *wait* | Pause |

Bruce may also pull: *forge the idea*, *write a PRFAQ*, *working backwards brief*.

---

## Alfred does

1. Load this shard + brief + `RESEARCH.md` (if exists) + `CONSTRAINTS.md`
2. Brief **Harper Row** (Task subagent or in-chat block labelled **Harper Row**):
   - Problem, who suffers, why now, proposed solution
   - Ask for press-release narrative + customer FAQ
3. Harper returns draft — Alfred synthesises ≤4 lines for Bruce
4. **UNKNOWN gaps** → Alfred asks Bruce **one question per turn**
5. Persist answers same turn → update drafts
6. Write artifacts:
   - `gothamFiles/docs/PRODUCT-BRIEF.md` — one-page product story
   - `gothamFiles/docs/PRFAQ.md` — Press Release + FAQ (Amazon Working Backwards)
7. Extract candidate capabilities → hold for FEATURE_LIST step (do not lock F-ids here unless Bruce asks)
8. Set `phases.discovery.harper_prfaq: done` in `project-status.yml`

---

## PRFAQ.md template

```markdown
# PRFAQ — [product name]

> Harper Row · [date]

## Press release (future launch)

**Headline:** …

**Subhead:** …

**Summary paragraph:** …

**Problem paragraph:** …

**Solution paragraph:** …

**Quote from customer:** …

**Quote from Master Bruce / founder:** …

**How to get started:** …

## FAQ

### External (customer)

**Q:** …  
**A:** …

### Internal (build team)

**Q:** …  
**A:** …

## Capabilities implied (for FEATURE_LIST pass)

- …
```

---

## PRODUCT-BRIEF.md template

```markdown
# Product brief — [name]

## One-liner
…

## Problem
…

## Users
…

## Solution
…

## Success metrics
…

## Non-goals (v1)
…

## Dependencies / assumptions
…
```

Feed non-goals → `OUT_OF_SCOPE.md` at FEATURE_LIST time.

---

## Rules

| Do | Don't |
|----|-------|
| Working Backwards — customer-visible outcome first | Jump to implementation stack |
| One question per turn | Lock FEATURE_LIST without Bruce approving list step |
| Offer grill-with-docs after Harper if domain terms still fuzzy | Replace Barbara Tower review |

Harper never writes yaml or talks to Bruce directly — Alfred mediates.

---

## Related

- `playbook-vicki-vale.md` — research (optional, often before Harper)
- `playbook-discovery.md` sub-step 0 — grill-with-docs (domain terms)
- `tower-review.md` — Barbara adversarial review (after FEATURE_LIST draft)
