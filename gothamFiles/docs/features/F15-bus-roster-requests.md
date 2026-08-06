# F15 — Bus roster & requests

## User Story
As a LinkedContact of a bus-enrolled student, I want to see route/stop/status and request bus/route/stop changes so that Admin can approve transport needs — without live GPS.

## Acceptance Criteria
1. Only students marked bus-enrolled expose bus module data to their LinkedContacts.
2. LinkedContact sees assigned route, stop, and status for the active bus-enrolled child.
3. LinkedContact can submit requests: enrol bus / new route / new stop; Admin approves or rejects.
4. No live GPS coordinates are stored or shown in this feature.
5. Non-bus student bus deep link returns 404/hidden module.
6. Freeze blocks new requests.
7. [edge case] Duplicate stop requests from two LinkedContacts dedupe to one open request per student+stop.
8. [edge case] After leave transport mid-term, enrolment revoked; historical requests retained read-only.

## Screens
- parent/bus → `/parent/bus` · AC: 1–8
- admin/bus → `/admin/bus` · AC: 3, 7–8

## Edge Cases & Error States
- 7–8. [edge case] Dedupe requests; mid-term leave
- [note] Driver app — out of scope

## Security
- [x] Auth required: Y — LinkedContact / Admin
- [x] Auth scope: bus-enrolled StudentLink / admin
- [x] Input fields at risk: stop/route text
- [x] Sensitive data in response: Y — route/stop (location-ish)
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: Y — dedupe open requests

## Architecture class
- Class: crud

## Non-functional
- N/A — crud path at school scale; no realtime/fan-out write path on this feature

## Feature flag
- Required: N

## Out of Scope (this feature)
- Live GPS tracking
- Driver/parent live map

## Risk
- Level: medium
