## F2 — Auth & sessions

**User story:** Login, logout, password reset, and secure sessions for Admin / Teacher / LinkedContact — web HttpOnly cookie, mobile Bearer in secure storage.

**Changes**
- [backend: added login, logout, getMe, forgotPassword, resetPassword routes, session-auth middleware, and rate-limit middleware]
- [frontend: added AuthLayout, LoginPage, ForgotPasswordPage, ResetPasswordPage, DashboardPage, error state handling, field validation hook]
- [schema: added reset_store, session_store, user_store using KV]

**ACs covered:** 1, 2, 3, 4, 5, 6, 7, 8
**Security:** session-auth middleware implemented, input validation handled in frontend and endpoints, rate limiting added for login and reset routes.
**Test evidence:** 14/14 tests pass (API unit integration tests for auth routes)
**Breaking changes:** none
**Manual verification:** 
- Test logging in via admin interface with valid credentials.
- Test hitting protected API routes without auth token to verify 401 response.
- Test rate limit on login (attempt > 5 times within a minute).
