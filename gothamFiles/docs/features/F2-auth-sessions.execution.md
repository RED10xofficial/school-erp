# F2 — Auth & sessions — Execution packet

> Compact anchor for LEAN loops. PRD: `F2-auth-sessions.md`.

## Mission

Login, logout, password reset, and secure sessions — **Admin on web** (HttpOnly cookie), **Teacher / LinkedContact on mobile** (Bearer in secure storage).

## Done when

- [AC 1] Valid credentials → session + protected `GET /v1/me`
- [AC 2] Invalid credentials → 401; no session created
- [AC 3] Logout invalidates current session; later protected calls → 401
- [AC 4] Reset issues time-limited single-use token; set password once
- [AC 5] Unauthenticated protected routes → 401
- [AC 6] Web: HttpOnly Secure SameSite cookie; mobile: Bearer in secure store
- [AC 7] Multi-device allowed; logout invalidates that session only
- [AC 8] Expired/reused reset token → clear error; password unchanged

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f2.yaml` |
| Backend | `apps/api/src/modules/auth/`, session middleware, KV sessions |
| Frontend | `apps/admin` Admin auth routes only; `apps/mobile` AuthStack for Teacher / LinkedContact |
| Tests | `apps/api/src/modules/auth/**/*.test.ts` |

## Security touch

Rate-limited login + reset; CSRF-aware cookies; hashed passwords + pepper; session ids in KV; no password hashes in responses; multi-device sessions (logout scopes to current session).

## STOP WHEN

All AC tests green, OpenAPI routes implemented, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- RBAC / mode switch (F3)
- Provisioning UI (F4)
- SSO / OAuth
- Hardcoded design values — tokens only
