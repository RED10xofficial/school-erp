# Security Architecture — ClassSync

## Trust boundaries

| Boundary | Description |
|----------|-------------|
| **Browser / mobile app** | Untrusted UI; stores session token only (HttpOnly cookie web / secure store mobile) |
| **API (Workers)** | AuthZ, validation, DPDP guards, redaction before AI provider |
| **D1 / KV / R2** | Platform-encrypted at rest; app never logs PII in plain text |
| **Third-party** | Razorpay (payments), AI provider (de-identified payloads only) — verify signatures / TLS |

## Auth model

- **Identity:** email (or phone) + password; Admin provisions all accounts (F4).
- **Session:** server-side session id in **KV**; web uses HttpOnly Secure SameSite cookie; mobile uses Bearer token header.
- **Multi-device (F2):** multiple concurrent sessions allowed; logout / expiry invalidates **that session only** (not all devices).
- **Password:** bcrypt/argon2 hash + `PASSWORD_PEPPER`; reset via time-limited single-use token (hashed at rest).
- **RBAC:** capabilities Admin | Teacher | LinkedContact (F3).
- **Dual-role:** explicit **mode** on session (`Teacher` | `LinkedContact`); middleware enforces hard boundary — cross-mode IDOR returns 403.
- **Rate limits:** login, password reset, chat send, fee pay, AI invoke — KV sliding window.

## Top threats

1. **IDOR on student data** → every `:studentId` route checks StudentLink + freeze + mode; never trust client-supplied scope alone.
2. **Cross-mode leakage (Teacher sees parent view)** → session mode required; audit mode switches; push/deep links block without switch.
3. **DPDP consent bypass** → PrimaryGuardian consent before processing; freeze all LinkedContacts on revoke; AI separate consent.
4. **AI re-identification / name leak** → redaction layer strips names/IDs before provider; fail-closed on scrub failure; no child name in logs.
5. **Payment webhook forgery** → HMAC verify Razorpay signature; idempotent event store; atomic due status transition.
6. **XSS in chat/announcements** → sanitize HTML (allowlist) or plain text v1; CSP on admin web.

## Data

- **PII:** Y — student names, contact details, attendance, marks, fees, chat, leave, bus stops, AI prompts (local).
- **Secrets:** GitHub Environments + Wrangler secrets — never in repo.
- **Encryption:** TLS in transit; Cloudflare at-rest for D1/KV/R2; password hashes one-way.

## Tenancy

**Single-school deploy.** All rows belong to one `schools` row. No tenancy column.

## HTTP security headers (admin web + API CORS)

Set in Cloudflare Pages `_headers` and Worker middleware:

| Header | Value |
|--------|-------|
| CORS | Admin origin + mobile app scheme only — never `*` in production |
| CSP | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:` |
| HSTS | `Strict-Transport-Security: max-age=31536000; includeSubDomains` |
| X-Frame-Options | `DENY` |
| X-Content-Type-Options | `nosniff` |
| Referrer-Policy | `strict-origin-when-cross-origin` |

## Compliance (DPDP)

- PrimaryGuardian records consent with purpose (processing, AI).
- Data minimization: LinkedContacts cannot see each other's contact details.
- Audit trail: consent, attendance corrections, fee payments, marks publish, mode switches.
- Children's data: freeze on primary revoke; no marketing use; AI on-demand only with separate consent.
- Retention: policy TBD in NFR follow-up for AI provider logs — default no long-term storage of raw prompts at provider.

## OWASP touchpoints by feature

| Area | Mitigation |
|------|------------|
| Auth (F2) | rate limit, secure cookies, CSRF token on web mutations |
| RBAC (F3) | mode middleware, audit |
| Roster (F4) | transaction for primary guardian, unique constraints |
| Chat (F7) | XSS sanitize, IDOR on thread_id |
| Fees (F14) | webhook HMAC, idempotency, atomic ledger |
| AI (F16) | redaction, consent gate, rate limit |
| Admin AI copilot (F24) | Admin-only, tool allowlist, proposal HITL, prompt injection guards, on-device STT, no names in model prompts |
