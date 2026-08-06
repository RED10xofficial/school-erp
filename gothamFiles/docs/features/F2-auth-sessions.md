# F2 — Auth & sessions

## User Story
As an Admin, Teacher, or LinkedContact, I want to log in, stay signed in securely, log out, and reset my password so that only provisioned users access ClassSync.

## Acceptance Criteria
1. Provisioned user with valid credentials receives an authenticated session and can call a protected “me” endpoint.
2. Invalid credentials return 401 and do not create a session.
3. Logout invalidates the current session; subsequent protected calls return 401.
4. Password reset flow issues a time-limited token and allows setting a new password once; reused token fails.
5. Unauthenticated access to protected API routes returns 401.
6. Session cookies/tokens are HttpOnly (web) / secure storage (mobile) per platform guidance in SECURITY.md (when written).
7. [edge case] Concurrent login on a second device does not grant the first device access after explicit logout on the second (or documented single-session policy is enforced and tested).
8. [edge case] Reset token expired or already used returns a clear error and does not change the password.

## Screens
- login → `/login` (Admin web) · components: AuthLayout, Input (email/phone), Input (password), Button (primary submit), Button (ghost → forgot), ErrorState (401 / WRONG_CLIENT) · AC: 1–2, 5
- forgot-password → `/forgot-password` (Admin web) · components: AuthLayout, Input (email/phone), Button (primary), Toast (success), ErrorState (rate-limit) · AC: 4, 8
- reset-password → `/reset-password?token=` (Admin web) · components: AuthLayout, Input (new password), Input (confirm), Button (primary), ErrorState (expired/used) · AC: 4, 8
- (mobile) AuthStack: Login → ForgotPassword → ResetPassword · components: same primitives (RN), secure storage for session · AC: 1–5, 6
- (shell) logout control → AppShell TopBar (Admin web) · components: Button (ghost/destructive) · AC: 3, 7

## Edge Cases & Error States
- 7. [edge case] Concurrent / multi-device session policy enforced
- 8. [edge case] Expired/reused reset token fails closed
- [note] Rate-limit messaging copy — cosmetic if framework returns 429

## Security
- [x] Auth required: Y — establishes auth for all roles
- [x] Auth scope: user owns own session
- [x] Input fields at risk: email/phone, password, reset token
- [x] Sensitive data in response: Y — no password hashes; minimal profile fields only
- [x] File upload involved: N
- [x] Rate limiting needed: Y — login + reset endpoints
- [x] OWASP relevance: CSRF (web), credential stuffing
- [x] Concurrent access risk: Y — multi-device sessions allowed; logout invalidates current session only (SECURITY.md)

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- Role permissions and mode switch (F3)
- Admin user provisioning UI (F4)
- SSO / OAuth social login

## Risk
- Level: medium
