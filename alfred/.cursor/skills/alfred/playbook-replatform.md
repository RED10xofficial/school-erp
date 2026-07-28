# Alfred — Replatform / strangler rewrite

> Engagement: **rewrite**. Replace or extract from a living system without a reckless big-bang.

---

## Goal

Strangler slices as F-ids, compatibility tests, parallel-run where needed, cutover milestone. RETROFIT still forbids rewriting working code *just to fit docs* — this playbook is the explicit exception path when Bruce chooses replacement.

---

## Strategy pick (Bruce confirms one)

| Strategy | When |
|----------|------|
| **A — Strangler** | Extract seams behind facades; route traffic slice by slice (default) |
| **B — Parallel run** | Old + new for a period; compare outputs |
| **C — Freeze + cutover** | Short freeze; only when volume/risk allow |

---

## Pipeline

1. **Survey** — reuse retrofit STEP 1 → `PROJECT-CONTEXT.md` + MAP-REPORT if large.
2. **Seam map** — `gothamFiles/docs/REPLATFORM.md`: bounded contexts, strangler entry points, shared data risks.
3. **FEATURE_LIST** — each slice is an F-id with `type: strangler` (or foundation for new runtime).
4. **Compatibility tests first** — characterize legacy behaviour before changing routes.
5. **Cave PASS** — arch + cutover plan reviewed (`architecture.arch_review: pass`).
6. **feature_loop** per slice — demo proves parity ACs (binary: old vs new outputs match on fixture set).
7. **Cutover milestone** — traffic switch checklist + rollback; Solstice before full decommission.

---

## Parity ACs (mandatory — Fox)

Every strangler F-id PRD includes:

- Fixture corpus path
- Compare command / test name
- Acceptable delta (default: zero functional delta)

Before demo Fox FAIL unless either:

1. `gothamFiles/.gate/FN-parity.json` — `{ "fixture": "…", "compare": "…", "pass": true }`, or
2. PRD text contains **Fixture corpus** and **Compare command** (or **Parity AC**)

`REPLATFORM.md` must exist (seam map) and mention fixture/parity/compare approach.

---

## Will not

- Rewrite the whole estate in one F-id
- Delete legacy paths before parity demo_approved
- Skip rollback note on cutover
