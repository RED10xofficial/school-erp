# F25 — Smart announcement segments — Execution packet

> PRD: `F25-smart-announcement-segments.md`. Screen map: extend `gothamFiles/design/F10/screen-map.md` (compose + fees CTA).

## Intent
Admin publishes to **dynamically computed** student sets; v1 = **fee overdue** after F14 ledger exists. Reuses F10 delivery; adds preview + snapshot.

## AC checklist (v1)
- [AC 1–7] fee_overdue audience + filters + preview counts + publish + metadata + F14 gate
- [AC 8–9] pay-between-preview; correction lock
- [AC 10–11] preview API counts-only; 403 non-Admin
- [AC 12] fees screen Send reminder shortcut

## Build order
1. **F14** — due model + `listOverdueStudentIds(kv, filters)` in fees module
2. **API** — preview route; extend `createAdminAnnouncement` for `fee_overdue` + snapshot ids
3. **Admin web** — compose audience + async preview banner; fees CTA
4. **Tests** — `f25-segment-fee-overdue.test.ts` (preview counts, publish, empty 422, paid-between-preview)
5. **i18n** — `admin.announce.segment.feeOverdue`, preview labels

## Touch surfaces
| Layer | Path |
|-------|------|
| Backend | `apps/api/src/modules/fees/` (F14) + `announcements/admin-announce-store.ts` |
| OpenAPI | `gothamFiles/openapi/f10.yaml`, `f14.yaml` |
| Admin web | `AnnouncementsComposePanel.tsx`, fees page (F14) |
| Mobile parent | no change |

## Security
Admin-only; preview returns counts not names; segment query scoped to school roster; reuse F10 rate limit.

## Out of scope this loop
- leave_pending, absent_today, bus_route segments
- Copilot tool (F24)
- Scheduled/auto reminders
