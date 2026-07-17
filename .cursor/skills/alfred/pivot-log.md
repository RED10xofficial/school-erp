# Alfred — Pivot log

> Append-only record of every direction change. Load when: scope changes, Bruce asks "how did we get here", orient detects pivot_count ≥ 5 on any feature, or session restarts on a project > 30 days old.

---

## File location

`gothamFiles/docs/PIVOT-LOG.md` — created empty at discovery; never deleted.

---

## When to append

Alfred appends one entry to `PIVOT-LOG.md` after **every** scope-change event:

| scope-change.md flow | Pivot type |
|---------------------|-----------|
| Drop feature | `drop` |
| Add feature | `add` |
| Pivot / expand | `pivot` |
| Reorder milestone | `reorder` |
| Revive dropped feature | `revert` |

Append **same turn** as the scope change, before Fox `--orient`.

---

## Entry format

```markdown
## P[NNN] — [YYYY-MM-DD] — [TYPE]

**Trigger:** "[Bruce's exact words or paraphrase]"
**Affected:** [F-id list + feature names]
**Status at pivot:** [what was in-progress, or "planned only"]
**Action taken:** [moved to OUT_OF_SCOPE / added to FEATURE_LIST / PRD reset / etc.]
**Architecture change:** [None / describe if CONSTRAINTS or ARCHITECTURE.md updated]
**Conflicts detected:** [None / describe contradiction-scan findings]
**Decision ref:** [decisions[] key from project-status.yml]
```

For `revert` type, add:

```markdown
**Reverts:** P[NNN of the original drop/pivot]
**Recovery notes:** [what code/docs are still usable vs. needs rework]
```

---

## Revert / revive flow (not in scope-change.md generic flows)

When Bruce revives a dropped feature or returns to a previous idea:

1. **Identify the original entry** — scan PIVOT-LOG.md for the drop/pivot that archived this feature
2. **Contradiction scan** — Fox `--contradict` against current ARCHITECTURE.md, CONSTRAINTS.md, NFR.md
3. **Report conflicts** (one line each) — Alfred does not silently patch; Bruce chooses which wins
4. **Check code residue** — look for partial work in `tech_debt[]` and git (`feature/fN-*` branch)
5. **PRD refresh** — if the feature's PRD is > 1 pivot old, flag *"PRD may be stale — shall I refresh?"*
6. **Move back** — `OUT_OF_SCOPE.md` → `FEATURE_LIST.md`; add to `project-status.yml` `features[]`
7. **Append P[NNN] revert entry** to PIVOT-LOG.md
8. **Fox `--orient`** → gate as normal

Alfred one-liner to Bruce: *"Reviving [F-id]. I found [N] conflicts and [code residue / no residue]. Shall I proceed?"* — one confirm only.

---

## Orient read rule

Fox reads PIVOT-LOG.md at `--orient` and sets:

```json
"pivot_count_total": 7,
"pivot_count_by_feature": { "F3": 3, "F5": 2 },
"last_pivot_date": "2026-07-14",
"features_reverted": ["F3"]
```

Alfred uses this to:
- Surface "F3 has changed direction 3 times" in status if Bruce asks
- Trigger churn standing order (see `standing-orders.md`) if any feature ≥ 3 pivots
- Skip re-asking locked decisions that are in the log as "decided after revert"

---

## Bruce query

When Bruce says *"how did we get here"* / *"show pivot history"* / *"what changed"* / *"pivot log"*:

1. Read PIVOT-LOG.md
2. Summarise in ≤ 5 lines:
   - Total pivots: N
   - Most-changed feature: F3 (3 changes)
   - Last pivot: [date + one-line description]
   - Reverted features: [list]
3. Offer: *"Shall I show the full log?"* — only if > 5 entries

---

## Example entries

```markdown
## P001 — 2026-07-10 — drop

**Trigger:** "Remove social auth from v1"
**Affected:** F3 (Social Login)
**Status at pivot:** F3 backend sub-step 2/4 in-progress
**Action taken:** Moved to OUT_OF_SCOPE.md; partial backend handlers logged in tech_debt[TD-3]
**Architecture change:** None
**Conflicts detected:** None
**Decision ref:** decisions[2026-07-10-drop-f3]

---

## P002 — 2026-07-14 — revert

**Trigger:** "Actually let's go back to the social login plan"
**Reverts:** P001
**Affected:** F3 (Social Login)
**Status at pivot:** OUT_OF_SCOPE; tech_debt[TD-3] has partial backend handlers
**Action taken:** Moved back to FEATURE_LIST.md; F3 re-added to project-status.yml; PRD flagged for refresh
**Architecture change:** ARCHITECTURE.md §Auth was updated for magic-link during P001 — contradiction raised
**Conflicts detected:** ARCHITECTURE.md §Auth conflicts with F3 OAuth requirement — Bruce chose: revert auth section
**Recovery notes:** tech_debt[TD-3] handlers are reusable; schema migration not yet run so no rollback needed
**Decision ref:** decisions[2026-07-14-revive-f3]
```
