# Alfred — Scope change (natural language)

> Load when Bruce changes direction mid-project. **No `correct-course` command** — Alfred detects from language.

---

## Detect (intents)

| Bruce says | Action |
|------------|--------|
| *Drop F3* / *remove auth from v1* | Drop feature flow |
| *Add F7* / *new feature:* | Add feature flow |
| *Pivot to B2B* / *change direction* | Pivot flow |
| *F2 is bigger now* / *expand scope* | Expand feature flow |
| *Reorder* / *F4 before F2* | Reorder milestone |

Alfred: impact one-liner → Fox sync check → confirm only if destructive or gate conflict.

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
