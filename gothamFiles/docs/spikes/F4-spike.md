# Spike: F4 Admin roster — PrimaryGuardian transaction model

## Unknown

Can D1 + Drizzle enforce student + PrimaryGuardian StudentLink + consent in one atomic transaction with exactly-one-primary invariant?

## Approaches

1. **Single Drizzle transaction** — insert student, student_link (is_primary_guardian=true), dpdp_consent in one `db.transaction()`; partial unique index on `(student_id) WHERE is_primary_guardian = 1 AND status = 'active'`.
2. **Stored procedure** — SQLite trigger; harder to test/migrate in Workers.
3. **App-only check** — race on concurrent creates; reject for F4 high-risk DPDP feature.

## Recommendation

**Approach 1** — Drizzle transaction + partial unique index. Matches DATABASE.md invariants; testable in Vitest against local D1; no architecture change.

## Architecture impact

None — confirms existing DATABASE.md design. Freeze state: set all `student_links.status = 'frozen'` for student when primary consent revoked (AC6).
