# ClassSync — CI/CD

> GitHub Actions · Cloudflare Workers + Pages · Wrangler

## 1. Tool

**GitHub Actions** (`.github/workflows/`)

## 2. Pipeline stages

```
lint → typecheck → test → dependency-audit → secrets-scan → build → [load-test staging] → deploy → tag-release
```

| Stage | Command / action |
|-------|------------------|
| lint | `pnpm lint` (ESLint across packages) |
| typecheck | `pnpm typecheck` |
| test | `pnpm test` (Vitest unit + integration) |
| dependency audit | `pnpm audit --audit-level=high` |
| secrets scan | `npx secretlint "**/*"` + gitleaks on PR |
| build | `pnpm build` (api bundle check, admin Vite build) |
| load test | k6 against staging (main → prod only) |
| deploy | `wrangler deploy` (api) + Pages (admin) |
| tag release | git tag `vX.Y.Z` on prod success |

## 3. Environment matrix

| Env | Branch trigger | API | Admin | D1 |
|-----|----------------|-----|-------|-----|
| **dev** | local | wrangler dev | vite dev | local D1 |
| **staging** | `main` push | Workers staging | Pages preview | D1 staging |
| **production** | tag `v*` or manual approve | Workers prod | Pages prod | D1 prod |

Secrets: GitHub Environments (`staging`, `production`) → Cloudflare API token, Razorpay keys, Sentry DSN.

## 4. Secrets management

- **Never** in repo. Worker secrets via `wrangler secret put` / GitHub Actions OIDC to Cloudflare where configured.
- Razorpay, AI provider, SESSION_SECRET, PASSWORD_PEPPER — environment-scoped.
- Rotation: document in runbook; dual-write window for webhook secrets.

## 5. Branch model

| Branch | Purpose |
|--------|---------|
| `main` | integration; auto-deploy staging |
| `feature/*` | PR → CI only (no deploy) |
| tags `v*.*.*` | production deploy |

PR required for `main`. Required checks: lint, typecheck, test, audit, secrets-scan.

## 6. Security gates in CI

- **Dependency audit:** fail on HIGH/CRITICAL CVE (`pnpm audit --audit-level=high`).
- **Secrets scan:** `npx secretlint "**/*"` — fail on any match in tracked files.

## 7. Rollback (< 5 minutes)

**API (Workers):**
```bash
# List recent deployments
wrangler deployments list

# Roll back to previous version
wrangler rollback [DEPLOYMENT_ID]
```

**Admin (Pages):**
```bash
# Cloudflare dashboard → Pages → Deployments → Rollback to previous
# Or CLI:
wrangler pages deployment rollback --project-name classsync-admin
```

**D1:** forward migrations only — rollback = deploy previous Worker + restore D1 from last export if schema incompatible (rare; prefer forward fix).

Target: rollback decision + execute within 5 minutes using last known-good deployment id stored in release notes.

## 8. Semantic versioning + git tagging

On successful **production** deploy, CI reads `CHANGELOG.md` `## [vX.Y.Z]` header, creates and pushes tag `vX.Y.Z`.

- **Major:** breaking API or migration requiring client update
- **Minor:** new feature milestone (M1, M2, …)
- **Patch:** bugfix, hotfix

## 9. Load test gate (NFR: p95 < 400 ms, uptime 99.5%)

**When:** before production deploy from `main` (staging gate).

**Tool:** k6 — stub at `tests/load/smoke.js`:

```javascript
// tests/load/smoke.js — paths filled at F1 sub-step 3
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)<400'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const res = http.get(`${__ENV.API_BASE}/v1/health`);
  check(res, { 'status 200': (r) => r.status === 200 });
  // TODO F1+: add GET /v1/me with test token, roster list cursor
}
```

**Fail pipeline if:** p95 > 400 ms or error rate > 1% on staging.

**Skip:** not applicable — NFR has numeric targets.
