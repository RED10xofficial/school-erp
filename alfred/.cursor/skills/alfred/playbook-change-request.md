# Alfred — Change request / change order

> Engagement: **cr**. Load when Bruce brings a formal CR, change order, or SOW delta — not casual *add F7* (that stays `scope-change.md`).
> Under milestone freeze, *add* always routes here.
> Under **dual-track** after first ship: unlisted new F-ids also route here (or freeze first) — see `playbook-dual-track.md` + `scope-change.md` § Add vs CR.

---

## Goal

Capture impact before code. Bruce approves the CR packet; Alfred executes by size. Fox owns folder + approval file.

---

## Intake (same turn — Alfred; Fox writes disk)

1. Infer slug from brief (e.g. billing). Fox:

```bash
node scripts/alfred-fox.mjs --cr-init --slug billing --summary "…"
```

Creates `gothamFiles/changes/CR-NNN-slug/` with `proposal.md` · `impact.md` · `estimate.md` · `delta.md` · `tasks.md`.

2. Set `project.engagement_mode: cr` and `project.current_cr: CR-NNN` in yaml.
3. Fill impact/estimate/delta in the same turn (token-light: bullets only).
4. **When CR touches schema:** fill `impact.md` Data section (entities, columns, indexes, backfill, downtime); update `DATABASE.md` + PRD/OpenAPI in delta **before** migration code (`engineering-gates.md` §8.4, §9.2).
5. **When CR touches infra** (compute tier, new DB/cache, scale NFR, hosting change) **and** `devops_required: true`:
   - Update `impact.md` § Infra with before/after platform choice
   - Refresh `COST-MODEL.md` — three-number delta for Bruce
   - If Δ monthly > `project.cost_approval_threshold_usd` → wait for Bruce *proceed* before code
   - Update `PLATFORM-OPS.md` threshold matrix if monitoring triggers change
6. One line to Bruce: *"CR-003 touches F2 auth — estimate M. Proceed?"*

---

## Size → track

| Estimate | Track | Loop |
|----------|-------|------|
| S (≤2 ACs, ≤1 file domain) | nano or bat-signal | Fix/build → verify → *I approve* |
| M (one feature slice) | gotham-lite | PRD delta → implement → demo |
| L (multi-feature / arch) | gotham | Full planning for affected F-ids |

---

## Gates

1. **CR approve** — Bruce *proceed* → Fox writes approval (Alfred runs, Bruce never types the command):

```bash
node scripts/alfred-fox.mjs --cr-approve --cr CR-NNN
```

→ `gothamFiles/.approvals/CR-NNN.cr`

2. Spec freeze — if PRD/ACs change, update SoT **before** code (including `DATABASE.md` for schema deltas).
3. Demo — *I approve* as usual; internal-only CR: Fox verify + *I approve* on impact checklist.
4. Archive after ship:

```bash
node scripts/alfred-fox.mjs --cr-archive --cr CR-NNN
```

Merges `delta.md` into `gothamFiles/specs/changes/spec.md`; moves folder to `gothamFiles/changes/archive/`.

5. Append `cr` entry to `PIVOT-LOG.md` with CR-id. Clear `project.current_cr` when done.

---

## Will not

- Start code before CR approve when estimate ≥ M **or** milestone freeze blocked the F-id
- Silent scope expand beyond `delta.md`
- Skip TRACEABILITY when ACs change
