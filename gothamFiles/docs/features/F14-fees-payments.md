# F14 — Fees & payments

## User Story
As a LinkedContact, I want to see dues/fines and pay school fees (Razorpay or office cash) so that the school ledger stays accurate; ClassSync license remittance stays offline.

## Acceptance Criteria
1. Admin can create fee dues/fines against a student; all active LinkedContacts of that student can view them.
2. LinkedContact can initiate Razorpay payment for an open due; successful payment marks due paid and records payer LinkedContact id.
3. Admin can record cash/offline payment against a due with payer note; idempotent with respect to due id.
4. Concurrent payments on same due: only one succeeds as paid; the other fails or credits per ledger rules (no double-pay).
5. Freeze blocks in-app pay for LinkedContacts; Admin may still record offline.
6. ClassSync ₹100–500/student license remittance is **not** collected in this feature (offline invoice/NEFT).
7. [edge case] Cash recorded then Razorpay webhook arrives → reconcile without double balance (idempotent ledger).
8. [edge case] Fine after partial payment recalculates remaining due visible to all LinkedContacts.
9. [edge case] Razorpay failure leaves due unpaid; no paid status without verified capture.
10. **F13 linkage:** When a paid extra service (`fee_amount_paise` set on offer) enrols a student (opt-in or waitlist promote), system creates one `fee_due` with `source_type = service` and `source_id = service_id`. At most one open due per `(student_id, service_id)`.
11. **F13 linkage:** Admin and student profile show service enrolment payment state from the linked due (`open` / `partial` / `paid`), amount owed, amount paid, and last payment channel — not duplicated on the enrolment row.
12. **F13 linkage:** Admin cash record and parent Razorpay against a service-sourced due use the same `fee_payments` ledger as manual dues (channel `cash` or `razorpay`, optional note / external ref).
13. [edge case] Admin voids service enrolment → due cancelled or adjusted per ledger rules; no orphan paid status.

## Service fees (F13 linkage) — locked design

| Layer | Responsibility |
|-------|----------------|
| **F13 `extra_services`** | Optional `fee_amount_paise` on offer (null = free). Display at opt-in only. |
| **F14 `fee_dues`** | One due per enrolled student per paid service. `source_type`, `source_id`, `amount_paise`, `fine_paise`, `status`, `due_date`. |
| **F14 `fee_payments`** | Payment events: `amount_paise`, `channel` (`razorpay` \| `cash`), `payer_linked_contact_id`, `external_ref`, `recorded_by_user_id`, `recorded_at`. |

**Fully paid** is derived: sum(`fee_payments.amount_paise`) ≥ `amount_paise` + `fine_paise` → due `status = paid`. Partial cash + later Razorpay = multiple payment rows on one due.

**Enrolment hook:** on successful enrolment or waitlist promote, if `fee_amount_paise > 0`, create due in same transaction as enrolment write.

## Screens
- parent/fees → `/parent/fees` · AC: 1–2, 5, 7–9, 11–12
- admin/fees → `/admin/fees` · AC: 1, 3–4, 6–8, 11–12
- admin/students/:studentId → student detail · Extra services table: fee + payment status from linked due; Fee payments section lists all dues (manual + service) · AC: 10–11

## Edge Cases & Error States
- 7–9. [edge case] Double-pay reconcile, fine recalc, gateway failure
- [note] Refunds — Admin manual v1

## Security
- [x] Auth required: Y — Admin / LinkedContact
- [x] Auth scope: admin ledger; StudentLink pay/view
- [x] Input fields at risk: amounts, payment ids
- [x] Sensitive data in response: Y — fee amounts, payment refs
- [x] File upload involved: N
- [x] Rate limiting needed: Y — pay initiate
- [x] OWASP relevance: IDOR, payment webhook forgery
- [x] Concurrent access risk: Y — due status transitions must be atomic

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: Y
- Flag key: `ff_fees_razorpay`
- Default: off
- Rollout: role-based (Admin enable per school)
- Cleanup milestone: M3 after stable

## Out of Scope (this feature)
- In-app ClassSync license remittance
- Multi-gateway

## Risk
- Level: high
- Reason: money + webhook idempotency — Spike for Razorpay + ledger design
