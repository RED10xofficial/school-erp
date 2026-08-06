# F13 — Extra services opt-in

## User Story
As an Admin, I want to offer optional services with capacity, and as a LinkedContact I want to opt in or join a waitlist so that the school can gauge demand without in-app service payment.

## Acceptance Criteria
1. Admin can create a service offer with capacity limit and open/close status.
2. LinkedContact can opt in an active non-frozen child while seats remain; enrolment count increments atomically.
3. When capacity is full, further opt-ins join waitlist in order.
4. Payment for services is offline/Admin-recorded only (no Razorpay in this feature).
5. Two LinkedContacts opting in the same child create one enrolment record.
6. Freeze blocks new opt-in; existing enrolment Admin-managed.
7. [edge case] Concurrent last-seat race: only one enrolment succeeds; others waitlisted or 409.
8. [edge case] Admin can promote waitlist when a seat frees.

## Screens
- admin/services → `/admin/services` · AC: 1, 4, 8
- parent/services → `/parent/services` · AC: 2–3, 5–7

## Edge Cases & Error States
- 7–8. [edge case] Race on last seat; waitlist promote
- [note] Service fee amount display optional informational only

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
- In-app payment for services
- Teacher-created services

## Risk
- Level: low
