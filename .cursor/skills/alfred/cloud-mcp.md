# Alfred — Cloud MCP (platform ops execution)

> **When `project.devops_required: true` AND platform_ops phase:** if Cloudflare or AWS MCP is available in Cursor, Alfred **MUST** use it for staging deploy, bindings, alarms, and pricing-aware steps — same discipline as `context7.md`.
> **When absent:** write `PLATFORM-OPS.md` manual steps; set `project.platform_ops.mcp_tier: manual`.

---

## Detect (every platform_ops turn)

1. Read `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml` — `mcp.cloudflare` / `mcp.aws` status
2. Read `orientation.json → environment_mcp_detected` and `environment_plugins_detected`
3. Infer hosting from `CONSTRAINTS.md` / `ARCHITECTURE.md` / `project.stack.hosting`

| Hosting signal | Preferred MCP |
|----------------|---------------|
| cloudflare, workers, wrangler, pages, d1 | **Cloudflare** (`plugin-cloudflare-*`) |
| aws, rds, ecs, lambda, fargate | **AWS** (when Bruce enabled AWS MCP) |
| fly.io, railway, render, vercel | **Manual CLI** — document in PLATFORM-OPS § MCP execution log |

---

## Cloudflare MCP

**When available — mandatory for:**

- Staging Workers/Pages deploy before prod
- Verify D1/R2/KV bindings match `ARCHITECTURE.md`
- Fetch current Wrangler/docs via Context7 if config unclear

**Procedure:**

1. Staging deploy first — never prod without Bruce *proceed*
2. Log every MCP call in `PLATFORM-OPS.md` § MCP execution log
3. On success → `.gate/PO-staging.json` `{ "pass": true, "at": "ISO", "summary": "…" }`
4. On MCP error → manual fallback steps + `mcp_tier: manual` in yaml

**Never:** delete production resources; change billable tier without three-number cost brief to Bruce.

---

## AWS MCP

**When available — mandatory for:**

- Staging resource describe/create (RDS, ECS, Lambda) per `PLATFORM-OPS.md`
- Snapshot policy documentation + example restore command
- CloudWatch alarm creation from `OBSERVABILITY.md` / threshold matrix

**Procedure:** same receipt + gate pattern as Cloudflare.

**Never:** open prod security groups to 0.0.0.0/0; drop databases; IAM wildcards without ADR.

---

## Manual tier (no cloud MCP)

1. `PLATFORM-OPS.md` is the deliverable — numbered CLI/console steps
2. Set `project.platform_ops.mcp_tier: manual`
3. Receipt: *"Cloud MCP not available — platform ops documented for Bruce execution."*
4. Do **not** claim staging deploy complete without Bruce confirmation

---

## Cost + MCP

When MCP returns sizing/pricing hints, update `COST-MODEL.md` and set `cost_confidence: high`.

When estimating without MCP, set `cost_confidence: low|medium` and cite public pricing URL + date in ## Assumptions.

Before compute tier change (Lambda → EC2, etc.): **three numbers** to Bruce — current, projected, delta — wait for *proceed* if above `cost_approval_threshold_usd`.

---

## Fox receipt (platform_ops complete)

Alfred sets in yaml:

```yaml
project:
  platform_ops:
    mcp_tier: cloudflare | aws | manual
    cost_model: true
    platform_ops_doc: true
    cost_reviewed: true
phases:
  platform_ops:
    status: done
```

Gate files: `PO-staging.json`, `PO-backup-drill.json` (concern if missing backup drill before prod).
