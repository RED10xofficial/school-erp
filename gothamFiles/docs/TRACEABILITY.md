# Traceability — ClassSync

| F | AC | Test | OpenAPI |
|---|-----|------|---------|
| F1 | 1. Repo contains apps/mobile, apps/admin, apps/api that boot | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 2. API deploys to Cloudflare Workers with D1, KV, R2 bindings | apps/api/src/f1-scaffold.test.ts | GET /v1/health |
| F1 | 3. i18n keys load for English and Malayalam in admin and mobile | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 4. CI runs smoke job typecheck or builds API + admin | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 5. No product business routes beyond health/ready | apps/api/src/f1-scaffold.test.ts | GET /v1/health |
