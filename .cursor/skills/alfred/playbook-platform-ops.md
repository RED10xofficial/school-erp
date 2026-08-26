# Alfred — Platform ops playbook

> **When:** `project.devops_required: true` AND (`current_phase: platform_ops` OR Bruce asks *platform ops* / *set up production* / *hosting setup*).
> **Skip entirely** when `devops_required: false` (e.g. native game, CLI, local-only).

---

## Goal

Provision or document production: cost model, deploy runbook, backup/DR, threshold actions — execute via cloud MCP when available; otherwise leave executable instructions for Bruce.

Reuse `engineering-gates.md` §21 (cost impact) and §22 (platform ops).

---

## Phase 0 — Confirm scope

State once:

- Platform target (from `ARCHITECTURE.md` / `CONSTRAINTS`)
- `devops_required` reason
- MCP tier: Cloudflare detected / AWS detected / manual only
- Budget target + ceiling from `NFR.md`

Bruce *proceed* if first run.

---

## Phase 1 — Cost model

Write or refresh `gothamFiles/docs/COST-MODEL.md` (template: `templates/cost-model.md.stub`):

1. Component table: compute, DB, cache, CDN, third-party — **baseline** and **spike** monthly USD  
2. Assumptions: region, req/day, concurrency, storage GB, pricing date  
3. `cost_confidence: high | medium | low` (MCP pricing vs public calculator vs estimate)  
4. Client line: *"Client should budget **$X–$Y/mo** at 12-month scale; **$Z/mo** at spike row in NFR."*  
5. Sync totals to `INFRA-MANIFEST.yml` → `monthly_estimate_baseline`, `monthly_estimate_spike`

Update `ARCHITECTURE.md` § Cost / budget to point at `COST-MODEL.md`.

**Phase 1b — Scaling forecast:** refresh `gothamFiles/docs/SCALING-FORECAST.md` (`scaling-forecast.md`):
- Reconcile current phase totals with `COST-MODEL.md`
- Extend horizon to 12 mo (and stretch if Bruce ambition requires)
- Ensure threshold matrix covers Lambda→ECS, cache, queue, Kafka, microservice extraction

---

## Phase 2 — Platform ops doc

Write `gothamFiles/docs/PLATFORM-OPS.md` (template: `templates/platform-ops.md.stub`):

1. **Environments** — dev / staging / prod URLs, deploy executor commands  
2. **Secrets checklist** — what Bruce sets in cloud console (no secret values in repo)  
3. **Backup & DR** — schedule, retention, restore command (e.g. RDS snapshot, R2 backup)  
4. **Monitoring** — alarms from `OBSERVABILITY.md` SLOs  
5. **Threshold → action → cost** matrix (performance, connections, error rate, cost alert at 80% budget)  
6. **Rollback** — verbatim from `CICD.md`  
7. **MCP execution log** — what Alfred ran vs `bruce_manual` steps

---

## Phase 3 — Execute (MCP or manual)

**Read `cloud-mcp.md` first** — mandatory MCP discipline when servers detected.

### Cloudflare MCP available

- Staging deploy first (Workers/Pages)  
- Verify bindings (D1/R2/KV) match `ARCHITECTURE.md`  
- Record commands + outcomes in PLATFORM-OPS § MCP execution log  
- Write `.gate/PO-staging.json` after successful staging reachability

### AWS MCP available

- Prefer **staging** resources first  
- Document RDS snapshot policy + example restore (do not delete prod)  
- CloudWatch alarms for p95 / error rate / DB connections from threshold matrix  
- Record in PLATFORM-OPS; gate files as below

### No cloud MCP

- PLATFORM-OPS is the deliverable — numbered console/CLI steps  
- Alfred does **not** claim deploy complete without Bruce confirmation  
- Offer: *"When you enable Cloudflare/AWS MCP, I can execute these steps."*

---

## Phase 4 — Drills & gates

| Gate | Evidence |
|------|----------|
| Staging reachable | `.gate/PO-staging.json` `{ "pass": true, "at": "ISO", "summary": "..." }` |
| Backup/restore drill | `.gate/PO-backup-drill.json` `{ "pass": true, "command": "...", "summary": "..." }` |
| Cost reviewed | `project.platform_ops.cost_reviewed: true` |
| Bruce approved prod cutover | `project.platform_ops.prod_approved: true` — never set without explicit *proceed* |

---

## Phase 5 — Demo & yaml

Demo to Bruce: cost summary + staging URL or dry-run report + one threshold row explained.

Update `project-status.yml`:

```yaml
project:
  platform_ops:
    status: done
    cost_model: true
    platform_ops_doc: true
    cost_reviewed: true
    mcp_tier: cloudflare | aws | manual
```

Set `phases.platform_ops.status: done` when complete.

---

## Will not

- Run prod cutover without Bruce *proceed* and backup drill gate  
- Increase monthly cost above ceiling without ADR + explicit approval  
- Require platform ops for `game-native`, `cli`, `library` (no deploy)  
- Store cloud credentials in git
