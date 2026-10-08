# ClassSync — Observability

> Structured logs · Sentry · Cloudflare Analytics · health checks

## 1. Log format

Structured JSON on every log line:

```json
{
  "timestamp": "2026-07-16T10:00:00.000Z",
  "level": "INFO",
  "service": "classsync-api",
  "trace_id": "abc123",
  "message": "attendance submitted",
  "user_id": "usr_…",
  "route": "POST /v1/attendance/days",
  "duration_ms": 42
}
```

Required fields: `timestamp`, `level`, `service`, `trace_id`, `message`.

## 2. Log levels

| Level | When |
|-------|------|
| DEBUG | local dev only — query timings, redaction steps |
| INFO | successful auth, publish, payment capture, startup config |
| WARN | rate limit hit, slow query > 200 ms, pool-wait N/A (D1), auth failure |
| ERROR | unhandled exception, webhook verify fail, AI scrub fail-closed |

## 3. Mandatory log events

- Auth failures (login, invalid session, wrong mode)
- Unhandled errors (with stack to Sentry, sanitized message in log)
- Slow D1 queries > **200 ms** (`query_ms`, `sql_hash`)
- External API failures (Razorpay, AI provider) with status code — no request bodies with PII
- **D1 / binding startup:** INFO on cold start with `{ environment, d1_binding: "DB" }` — no pool on Workers
- DPDP: consent accept/revoke, freeze/unfreeze, mode switch
- Fee: payment initiated, webhook processed, idempotent skip
- Marks: publish action
- ClassTeacher announce: create (`announce.create` audit + delivered/skipped counts); list teacher/parent INFO; auth deny WARN
- Admin announce: create (`admin_announce.create` audit + delivered/skipped); list INFO; validation/auth deny WARN+audit
- Extra services: admin create/update/promote (`services.admin_*` audit + INFO); parent opt-in INFO with outcome; auth/validation ERROR
- Parent attendance: month calendar INFO (`attendance month_calendar` + `month`, `student_id`, `day_count`); list fallback INFO (`attendance list_parent`); invalid month ERROR; frozen LinkedContact WARN via auth failure
- AI: invoke (prompt_hash only — no child name), scrub failure abort

## 4. Error capture

**Sentry** (`@sentry/cloudflare`) on API Worker.

- Init in `apps/api/src/instrument.ts`
- PII scrubbing: strip child names, emails from breadcrumbs
- Release tied to git tag / Worker version id

## 5. Uptime monitoring

**Better Stack** (or UptimeRobot) — external ping:

| Endpoint | Interval | Alert |
|----------|----------|-------|
| `GET /v1/health` | 1 min | 2 failures → page |
| Admin home (Pages) | 5 min | 2 failures → email |

## 6. Performance monitoring

- **Cloudflare Workers Analytics** — request count, errors, CPU time, subrequest latency
- **Web Vitals** (admin): RUM via `web-vitals` library → optional analytics endpoint (F1+)
- **Mobile:** Expo performance monitoring best-effort; no blocking on AI cold path (NFR)

## 7. Per-feature instrumentation

Every new feature sub-step 3.5 must add:
- INFO on critical success path (one line)
- ERROR on all handled failure branches
- Audit row for compliance actions (also in `audit_events` table)

## 8. Health check

`GET /v1/health`:

```json
{
  "status": "ok",
  "db": "ok",
  "uptime_s": 123,
  "version": "0.1.0"
}
```

- `db: "error"` if D1 `SELECT 1` fails → HTTP **503**
- `version` from Worker deployment metadata / `package.json`

## SLOs

| Metric | SLI | SLO | Alert threshold |
|--------|-----|-----|-----------------|
| API p95 | Worker route duration | < **400 ms** | > 400 ms for 5 m |
| Uptime | `/v1/health` external | **99.5%** / 30 d | below 99.5% rolling 24 h |
| Admin LCP | RUM p75 | < **2.5 s** | > 2.5 s for 1 h (staging+) |
| Error rate | 5xx / total requests | < **1%** | ≥ 1% for 5 m |

## Alert rule stubs

### API p95 (Cloudflare / Grafana)

```
# Alert: Workers p95 latency > 400ms for 5m
# Query (example): percentile(http_request_duration_ms, 95) > 400
# Notify: #classsync-alerts Slack / email on-call
```

### Uptime

```
# Healthcheck: GET https://api.<domain>/v1/health → 200 within 3s
# Alert: >2 consecutive failures in 2m → page on-call
```

### Error rate

```
# Alert: 5xx rate >= 1% over 5m window on production Worker
```

Wire stubs into Better Stack / Cloudflare Notifications at F1 sub-step 3.5.
