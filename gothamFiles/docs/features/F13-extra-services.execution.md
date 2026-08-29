# F13 — Extra services opt-in — Execution packet

> Compact anchor for LEAN loops. PRD: `F13-extra-services.md`.

## Mission

Admin offers optional services with capacity; LinkedContact opts in linked child or joins waitlist; payment offline/Admin-recorded only.

## Done when

- [AC 1] Admin creates service with capacity limit and open/close status.
- [AC 2] LinkedContact opts in non-frozen child while seats remain; atomic enrolment increment.
- [AC 3] Full capacity → further opt-ins join waitlist in order.
- [AC 4] No in-app payment — offline/Admin-recorded only.
- [AC 5] Two LinkedContacts same child → one enrolment record.
- [AC 6] Freeze blocks new opt-in; existing enrolment Admin-managed.
- [AC 7] Concurrent last-seat race — one enrolment; others waitlisted or 409.
- [AC 8] Admin promotes waitlist when seat frees.

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f13.yaml` |
| Backend | `apps/api/src/modules/services/` |
| Admin web | `/admin/services` |
| Mobile parent | `/parent/services` (More tab or home deep-link) |
| i18n | `packages/i18n` — `services.*`, `admin.services.*`, `parent.services.*` |
| Tests | `apps/api/src/modules/services/f13-services.test.ts` |

## Security touch

Admin write; LinkedContact opt-in via StudentLink; IDOR on student/service ids; atomic capacity with transaction; frozen → 403 on opt-in.

## STOP WHEN

All AC tests green, surfaces wired, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Razorpay or in-app service payment (F14)
- Teacher-created services
- Scope beyond PRD
