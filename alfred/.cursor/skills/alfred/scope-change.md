# Alfred — Scope change (natural language)

> Load when Bruce changes direction mid-project. **No `correct-course` command** — Alfred detects from language.
> Formal *change request* / *change order* / *SOW* → `playbook-change-request.md` (engagement `cr`), not this file.

---

## Detect (intents)

| Bruce says | Action |
|------------|--------|
| *change request* / *CR-* / *change order* / *SOW delta* | → `playbook-change-request.md` |
| *dual-track* / *requirements still changing* / *goalposts moving* / *MVP isn't locked* | Set `engagement_mode: dual-track` → `playbook-dual-track.md` (then apply change) |
| *Drop F3* / *remove auth from v1* | Drop feature flow |
| *Add F7* / *new feature:* | Add feature flow — see **Add vs CR** below |
| *Pivot to B2B* / *change direction* | Pivot flow |
| *F2 is bigger now* / *expand scope* | Expand feature flow |
| *Reorder* / *F4 before F2* | Reorder milestone |

Alfred: impact one-liner → Fox sync check → confirm only if destructive or gate conflict.

**Under freeze or dual-track post-ship:** one Bruce line before CR intake — *"Scope is frozen — I need a change request, not a casual add. Shall I open CR intake?"* (`workflow-calibration.md` §3). Route → `playbook-change-request.md`.

### Add vs CR (disambiguation)

| Situation | Route |
|-----------|--------|
| Milestone `frozen: true` | **CR only** — do not casual-add |
| `dual-track` + ≥1 `demo_approved` + new F-id not on any milestone | **CR or freeze first** — Fox FAIL if feature_loop starts without `.approvals/CR-NNN.cr` |
| Unfrozen greenfield / planned milestone member | Casual add OK (`Add feature` below) |
| Bruce says *change request* / *SOW* / *change order* | Always CR packet |

**Milestone freeze:** when `milestones[].frozen: true` (Bruce said *freeze M[n]*), further *add* requires CR intake. Fox sets `orientation.json → milestone_freeze` and **blocks** new F-ids in feature_loop until `.approvals/CR-NNN.cr` exists.

---

## Drop feature

1. Impact: OpenAPI, in-progress sub-steps, TRACEABILITY, dependents
2. Alfred reports: *"Dropping F3 affects [X]. Proceed?"* — only if in-progress or dependents
3. On proceed (or if trivial/planned-only):
   - `FEATURE_LIST.md` → `OUT_OF_SCOPE.md`
   - Remove from `project-status.yml` `features[]`
   - `ROADMAP.md` → ❌ Out of Scope
   - Append `drop` entry to `PIVOT-LOG.md` (`pivot-log.md`)
   - Fox `--orient` → gate

Bruce silent after *drop F3* on planned-only feature → Alfred executes, Receipt.

---

## Add feature

1. Assign next F-id, milestone, risk from brief
2. Append FEATURE_LIST, yaml, ROADMAP Planned
3. If architecture contradicts → one question or ADR
4. Append `add` entry to `PIVOT-LOG.md`
5. Continue lowest incomplete work unless Bruce said *start F7 now*

---

## Pivot / expand

1. Diff CONSTRAINTS/NFR/ARCHITECTURE impact
2. Update affected PRDs or flag *needs PRD refresh*
3. Reset in-progress sub-steps on affected F-ids if contract changed
4. ADR if irreversible
5. Append `pivot` entry to `PIVOT-LOG.md`

---

## Reorder

1. Milestone-safe reorder only
2. Never reorder past `demo_approved: true` without Bruce *reopen F2*
3. Append `reorder` entry to `PIVOT-LOG.md`

---

## Revert / revive dropped feature

> When Bruce says *"go back to [Fx]"* / *"revive [Fx]"* / *"let's use the original [idea]"* — load `pivot-log.md` revert flow.

Follow `pivot-log.md` § Revert / revive flow — do not inline the steps here.

---

## Fox after every scope change

```bash
node scripts/alfred-fox.mjs --orient
node scripts/alfred-gate.mjs
```

Alfred fixes yaml/disk drift Fox reports — Bruce does not sync manually.
