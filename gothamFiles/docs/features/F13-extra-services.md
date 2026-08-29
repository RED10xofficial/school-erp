# F13 — Extra services opt-in

## User Story
As an Admin, I want to offer optional services with capacity, and as a LinkedContact I want to opt in or join a waitlist so that the school can gauge demand without in-app service payment.

## Acceptance Criteria
1. Admin can create a service offer with capacity limit, open/close status, and optional **fee amount** (`fee_amount_paise`; null = free).
2. LinkedContact can opt in an active non-frozen child while seats remain; enrolment count increments atomically.
3. When capacity is full, further opt-ins join waitlist in order.
4. Service **payment collection** is owned by **F14** (Razorpay + admin cash on linked `fee_due`); F13 does not implement payment flows.
5. Two LinkedContacts opting in the same child create one enrolment record.
6. Freeze blocks new opt-in; existing enrolment Admin-managed.
7. [edge case] Concurrent last-seat race: only one enrolment succeeds; others waitlisted or 409.
8. [edge case] Admin can promote waitlist when a seat frees.
9. **F14 prep:** When `fee_amount_paise` is set, enrolment UI shows fee as informational until F14 ships; after F14, opt-in triggers due creation per F14 AC10.
10. Admin can scope a service to **whole school** or **one or more classes**; only students in selected classes see the offer and may opt in (403 otherwise).

## Screens
- admin/services → `/admin/services` · Admin web · AppShell, PageLayout, DataTable (service offers + enrolment/waitlist counts), SidePanel (create/edit: title, description, **audience**, **class multi-select**, capacity, **optional fee amount**, open/close status), Badge (open/closed/full), ConfirmDialog (close service / promote waitlist), Toast, ErrorState · AC: 1, 4, 8, 10
- admin/services waitlist → same route · SidePanel row action · promote next waitlisted child when seat frees · AC: 8
- parent/services → `/parent/services` · Mobile · ChildSwitcherChip, glass service cards (seats remaining / waitlist position, **fee if set**), GlassPrimaryButton opt-in, Banner (frozen child blocks opt-in), Toast, EmptyState, ErrorState · AC: 2–3, 5–7, 9
- admin/students/:studentId → student detail · Extra services enrolment list; **payment column wired in F14** · AC: 9

## Edge Cases & Error States
- 7–8. [edge case] Race on last seat; waitlist promote
- [note] Paid services: enrolment + due creation rules in F14 AC10–13

## Security
- [x] Auth required: Y — Admin / LinkedContact
- [x] Auth scope: admin write; StudentLink opt-in
- [x] Input fields at risk: service fields
- [x] Sensitive data in response: N beyond child enrolment
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: Y — capacity atomic decrement

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- Payment ledger, Razorpay, and cash recording (**F14**)
- Teacher-created services

## Risk
- Level: low
