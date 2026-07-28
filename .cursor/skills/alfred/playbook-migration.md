# Alfred — Migration-as-project

> Engagement: **migrate**. Schema or data migration **is** the work — not a side effect of a feature.

---

## Goal

Inventory → safe plan → dual-write/backfill → cutover → rollback drill → demo. Reuse `engineering-gates.md` §9 for dangerous SQL patterns.

---

## Steps

### 0 — Scope reflect-back

State: source system, target, volume class (rows / GB), downtime budget, success ACs (binary). Bruce *proceed*.

### 1 — Inventory

Write `gothamFiles/docs/migrations/MN-inventory.md`:

- Tables/collections and owners
- FK / dependency order
- PII columns
- Hot paths that read/write during migration

### 2 — Strategy ADR

One ADR: expand/contract, dual-write, blue/green, or freeze-window. Set `project.engagement_mode: migrate`.

### 3 — Plan + rollback

`gothamFiles/docs/migrations/MN-plan.md`:

- Step order (expand → backfill → switch reads → contract)
- Idempotency
- Rollback for each step
- Monitoring signals

### 4 — Implement (feature_loop shape)

Treat migration as F-id `type: migration`:

| Sub-step | Work |
|----------|------|
| 1 | Contracts / OpenAPI if API shape changes |
| 2 | Migration scripts + failing verification tests (row counts, checksums) |
| 3 | Apply to empty/dev; dry-run on staging snapshot |
| 3.5 | Observability: migration progress metrics + alerts |
| 4 | App dual-read/dual-write if required |
| 4.5 | Review + rollback drill evidence |
| 5 | Demo: dry-run report + rollback proof → *I approve* |

### 5 — Cutover checklist

Before prod: Bruce confirms freeze window. Alfred runs checklist in `MN-plan.md`. Never skip rollback drill.

---

## Gates (hard — Fox)

- §9 dangerous patterns → stop for Bruce
- `gothamFiles/docs/migrations/*-inventory.md` + `*-plan.md` before/during architecture
- No demo without staging dry-run: `.gate/MN-dry-run.json`
- No demo without rollback drill: `.gate/MN-rollback-drill.json` (`pass: true`, command, at)
- After demo: write `.gate/MN-cutover.json` (freeze window + checklist) before prod — Fox CONCERNS if missing

### Gate file shapes (minimal JSON)

```json
{ "pass": true, "at": "ISO-8601", "summary": "staging dry-run row counts matched" }
```

```json
{ "pass": true, "at": "ISO-8601", "command": "npm run migrate:rollback-drill", "summary": "rollback restored fixture DB" }
```

```json
{ "freeze_window": "…", "checklist_done": true, "at": "ISO-8601" }
```

---

## Will not

- Big-bang untested cutover
- Backfill in a single locking transaction on large tables without staging plan
