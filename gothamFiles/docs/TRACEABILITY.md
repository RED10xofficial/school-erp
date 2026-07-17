# Traceability — ClassSync

| F | AC | Test | OpenAPI |
|---|-----|------|---------|
| F1 | 1. Repo contains apps/mobile, apps/admin, apps/api that boot | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 2. API deploys to Cloudflare Workers with D1, KV, R2 bindings | apps/api/src/f1-scaffold.test.ts | GET /v1/health |
| F1 | 3. i18n keys load for English and Malayalam in admin and mobile | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 4. CI runs smoke job typecheck or builds API + admin | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 5. No product business routes beyond health/ready | apps/api/src/f1-scaffold.test.ts | GET /v1/health |
| F2 | 1. Valid credentials → session + GET /v1/me | apps/api/src/modules/auth/auth.test.ts | POST /v1/auth/login, GET /v1/me |
| F2 | 2. Invalid credentials → 401; no session | apps/api/src/modules/auth/auth.test.ts | POST /v1/auth/login |
| F2 | 3. Logout invalidates current session | apps/api/src/modules/auth/auth.test.ts | POST /v1/auth/logout, GET /v1/me |
| F2 | 4. Reset token issued; set password once | apps/api/src/modules/auth/auth.test.ts | POST /v1/auth/forgot-password, POST /v1/auth/reset-password |
| F2 | 5. Unauthenticated protected → 401 | apps/api/src/modules/auth/auth.test.ts | GET /v1/me |
| F2 | 6. HttpOnly cookie (web) / Bearer (mobile) | apps/api/src/modules/auth/auth.test.ts | POST /v1/auth/login |
| F2 | 7. Multi-device; logout scopes to session | apps/api/src/modules/auth/auth.test.ts | POST /v1/auth/login, POST /v1/auth/logout |
| F2 | 8. Expired/reused reset token → 422 | apps/api/src/modules/auth/auth.test.ts | POST /v1/auth/reset-password |
