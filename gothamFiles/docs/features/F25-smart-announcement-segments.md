# F25 — Smart announcement segments

> **Milestone M3** — ships with or immediately after **F14** (fee ledger). Bruce approved spec 2026-08-27.

## User Story
As an **Admin**, I want the system to identify students who match operational criteria (starting with **overdue fees**) and send an announcement to their LinkedContacts in one action, so fee reminders and similar notices reach the right families without manual list building.

## Problem
F10 structural audiences (school / class / division / student) and F23 custom groups (manual membership) do not cover **live operational sets** that change daily — overdue dues, pending leave, today's absences, etc. Office staff currently would search roster or export spreadsheets; that does not scale.

## Distinction from F23
| | F23 custom groups | F25 smart segments |
|---|---|---|
| Membership | Admin-defined, stored | **Computed at send time** from domain data |
| Example | Youth festival squad | All students with overdue fees |
| Stale lists | Possible if not updated | Always current when Admin publishes |

## Acceptance Criteria

### v1 — Overdue fees (requires F14)
1. Admin can choose audience **Students with overdue fees** on compose (and from Admin fees screen via **Send reminder** shortcut).
2. Optional filters: **class**, **division**, **minimum days overdue** (default: any overdue).
3. Before publish, Admin sees **preview counts**: students matched, deliverable LinkedContacts, frozen/skipped estimate (same semantics as F10).
4. Publish resolves matched students → F10 fan-out to non-frozen LinkedContacts; delivery uses existing parent feed (F8/F10/F21).
5. If **no students** match filters, publish returns 422 with clear message; compose shows empty preview.
6. If **F14 disabled** (`ff_fees_razorpay` off) or ledger empty, segment unavailable in UI (disabled + hint).
7. Announcement record stores segment metadata: `audience: fee_overdue`, optional `class_id`, `division_id`, `min_days_overdue` — for list/history display and corrections (AC 7 parity with F10).
8. [edge case] Student pays between preview and publish → excluded at resolve time (no double-send to cleared accounts).
9. [edge case] Correction follow-up on a segment announcement keeps same segment rules locked (mirror F10 `in_reply_to` behaviour).

### Preview API (read-only)
10. `GET /v1/admin/announcements/segments/fee-overdue/preview` returns `{ student_count, deliverable_count, skipped_count }` for current filters — no PII in response beyond counts.
11. Non-Admin → 403.

### Admin fees bridge (F14)
12. Admin fees list/screen exposes **Send fee reminder** when ≥1 overdue row visible in current filter; opens compose with segment pre-selected (title/body editable, optional template placeholder).

## Future segments (same pattern — not v1 AC)
Documented for roadmap only; each adds `audience` enum + resolver + preview endpoint:

| Segment | Depends | Delivers to |
|---------|---------|-------------|
| `leave_pending` | F11 | LinkedContacts of students with open pending leave |
| `absent_today` | F6 | LinkedContacts of students marked absent today |
| `bus_route` | F15 | LinkedContacts of students on route/stop |
| `service_waitlist` | F13 | LinkedContacts on waitlist for a service |

Implement one segment type end-to-end (fee overdue) before generalizing UI.

## Screens
- admin/announcements compose → audience **Overdue fees** + optional class/division/min-days + count preview · AC: 1–7, 10–11
- admin/fees → **Send reminder** action · AC: 12
- parent/announcements → unchanged (read path) · AC: 4

## Edge Cases & Error States
- 5, 8–9. Empty match, pay-between-preview, correction lock
- [note] Segment announce does not include fee amounts in push/title by default — body is Admin-authored (avoid accidental amount leaks in history)

## Security
- [x] Auth required: Y — Admin write; LinkedContact read via existing feed
- [x] Auth scope: Admin only for preview/create; segment queries respect Admin roster scope (single school)
- [x] Input fields at risk: title, body; filter ids (class, division)
- [x] Sensitive data in response: Y — counts only on preview; no student names in preview API
- [x] File upload involved: N
- [x] Rate limiting needed: Y — reuse F10 create rate limit
- [x] OWASP relevance: IDOR on class/division filters; XSS on title/body
- [x] Concurrent access risk: N — resolve-at-send is point-in-time

## Architecture class
- Class: fan-out (extends F10)
- Peak load: same as F10 school-wide; segment query bounded by school roster (~2000 students)
- Write path: F14 query overdue student ids → F10 `deliveryCountsForStudents` + KV indexes (reuse student/school index pattern or store segment snapshot ids on row for parent read — **resolve at read** via stored segment params + fee state, or **snapshot student ids at send** for stable parent visibility; **v1: snapshot student ids on announcement row** so paid-after-send does not hide message already delivered)
- Read path: parent feed unchanged; admin list shows segment label

### Snapshot vs live (decision)
**v1: snapshot at publish** — store `segment_student_ids[]` on announcement record (or secondary KV key). Parents who received the announce keep visibility even if fee paid later. New publishes use fresh query. Matches “reminder sent on date X” audit expectation.

## Non-functional
- Preview p95: < 400 ms at school scale
- Segment query must not block UI — preview loads async in compose
- i18n: EN + ML for segment labels and empty states

## Feature flag
- Required: Y — gated on F14
- Flag key: `ff_fees_razorpay` (segment hidden when fees off)
- Default: off
- Rollout: with F14 M3

## Out of Scope (v1)
- SMS / WhatsApp fee reminders
- Auto-scheduled recurring reminders (cron)
- Including exact fee amounts in announcement body from system merge fields
- F23 custom groups
- F24 copilot invoke (future: “remind overdue fees” → F25 preview + F10 proposal)

## Depends
- **F10** — create, fan-out, corrections
- **F14** — overdue definition: open due with `due_date < today` (school timezone) and status unpaid
- **F4** — roster class/division filters

## Risk
- Level: medium
- Reason: cross-feature query + snapshot size; mitigated by school-scale bounds and count-only preview

## OpenAPI (planned)
- Extend `f10.yaml` `AdminAudience` enum: `fee_overdue`
- New preview path under `/v1/admin/announcements/segments/fee-overdue/preview`
- `CreateAdminAnnouncementRequest`: optional `min_days_overdue`, reuse `class_id` / `division_id`
