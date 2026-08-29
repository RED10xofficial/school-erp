# F13 — Requirements reflect-back (sub-step 0)

> Bruce *proceed* 2026-08-29

1. **What:** Admin publishes optional extra services (capacity + open/close); LinkedContact opts in active non-frozen child or joins waitlist when full. Offline/Admin-recorded payment only.
2. **Who:** Admin creates/manages offers and waitlist promotion; LinkedContact opt-in scoped to StudentLink; frozen contact blocked on new opt-in (403).
3. **Done when:** AC 1–8 pass — atomic last-seat race, one enrolment per child per service, waitlist order, Admin promote on seat free.
4. **Out of scope:** Payment ledger / Razorpay (F14 owns service-sourced dues); teacher-created services; recurring service billing.
5. **Security touch:** IDOR on student_id/service_id; concurrent capacity decrement (409/waitlist); Admin-only write; no PII beyond enrolment status in list APIs.
