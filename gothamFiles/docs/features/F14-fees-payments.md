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

## Screens
- parent/fees → `/parent/fees` · AC: 1–2, 5, 7–9
- admin/fees → `/admin/fees` · AC: 1, 3–4, 6–8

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
