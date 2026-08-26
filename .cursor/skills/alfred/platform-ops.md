# Alfred — Platform ops & cost (conditional DevOps)

> **When `project.devops_required: true`** — Alfred runs platform ops after production readiness (or when Bruce asks *set up production* / *platform ops*).
> **When `false`** — skip `COST-MODEL.md`, `PLATFORM-OPS.md`, cloud MCP procurement, and Solstice hosting phases; keep product shipping docs only.

---

## When DevOps applies (Fox infers — Bruce confirms on ambiguity)

| Signal | `devops_required` |
|--------|---------------------|
| `web-app`, `api`, `mobile-backend`, `data-platform`, `integration` | **true** |
| Hosting/deploy in `CONSTRAINTS` / `ARCHITECTURE` / `CICD.md` | **true** |
| `engagement_mode: migrate` / `hypercare` / `incident` (prod estate) | **true** |
| `cli`, `library` with no deploy | **false** |
| **`game-native`** profile (Unity / Unreal / Godot / offline mobile game, no live backend) | **false** |
| `desktop` / `mobile` **client-only** — no API, no hosting, store/build pipeline only (`delivery_surfaces` ⊆ `{mobile, desktop, cli, library}`) | **false** |
| `mobile` + `api` (or hosted `web`) in `delivery_surfaces` | **true** — API/web hosting; mobile store ship stays in Solstice, not platform ops |
| `prototype` + explicit discard / no deploy | **false** |
| Bruce: *no DevOps* / *no hosting* / *local only* | **false** (log in `notes[]`) |

Fox sets `orientation.json → devops_required` and `project.devops_required` in yaml at discovery complete.

**Receipt when skipped:** *"DevOps not required for this project — [game-native / cli / local-only]. Skipping platform ops and cost model."*

---

## Artifacts (only when `devops_required: true`)

| File | Purpose |
|------|---------|
| `gothamFiles/docs/COST-MODEL.md` | Monthly estimates baseline + spike; assumptions; client budget |
| `gothamFiles/docs/SCALING-FORECAST.md` | Forward-looking phase roadmap — when to switch compute/bus/arch; Δ $/mo; Bruce alert calendar |
| `gothamFiles/docs/PLATFORM-OPS.md` | Deploy steps, backup/DR, threshold → action → cost matrix |
| `INFRA-MANIFEST.yml` | Sizing + `monthly_estimate_*`, `cost_confidence` |
| `.gate/PO-staging.json` | Staging dry-run (when MCP or manual) |
| `.gate/PO-backup-drill.json` | Backup restore proof |

Lite tier: merge cost + platform sections into `ARCHITECTURE.md` § Platform & cost — Fox validates combined doc.

---

## Cloud MCP (when available)

| MCP | Use for |
|-----|---------|
| **Cloudflare** (`plugin-cloudflare-*`) | Workers/Pages deploy, D1/R2/KV, wrangler, observability bindings |
| **AWS** (when Bruce enables AWS MCP) | RDS snapshots, ECS/Lambda, CloudWatch alarms, pricing-aware sizing |
| **Neither** | Write `PLATFORM-OPS.md` with exact CLI/console steps; set `cost_confidence: low` |

**Authority:** Same as `context7.md` — **mandatory when MCP server detected**; honest fallback when absent.

**Never** change billable prod resources without Bruce *proceed* when monthly delta exceeds `project.cost_approval_threshold_usd` (default **25**) or crosses `NFR.md` budget ceiling.

---

## Cost communication (before any infra change)

Alfred states **three numbers** to Bruce:

1. Current estimated monthly total  
2. Projected monthly after change  
3. Delta — and whether it crosses **budget target** vs **budget ceiling**

Example:

> *"Master Bruce — the PDF worker exceeds Lambda limits. ECS Fargate 0.5 vCPU adds **~$55/mo** (total **~$72/mo**, under your **$150** ceiling). The client should plan **$72–$95/mo** at spike load. Proceed?"*

Write or update `COST-MODEL.md` and an ADR when platform choice changes (Lambda → EC2, etc.).

---

## Load

- **Playbook:** `playbook-platform-ops.md`
- **Scaling forecast:** `scaling-forecast.md` — write/refresh when NFR scale known; starts small, maps Lambda→ECS, monolith→µs, Kafka timing
- **Cloud MCP:** `cloud-mcp.md` — mandatory when MCP detected (mirror `context7.md`)
- **Solstice skill:** cost + DevOps sections in production-readiness audit
- **Gates:** `engineering-gates.md` §21–§22
