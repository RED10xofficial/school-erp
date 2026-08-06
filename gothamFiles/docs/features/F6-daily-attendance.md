# F6 — Daily attendance

## User Story
As a ClassTeacher, I want to mark and correct daily attendance for my main class so that LinkedContacts see accurate presence and the school has an audit trail.

## Acceptance Criteria
1. Only the ClassTeacher of a class/division can submit that class’s daily attendance for a date.
2. Attendance marks each enrolled student Present/Absent/Leave (or equivalent enum) for the day.
3. ClassTeacher can correct a submitted day’s marks; each change writes an audit entry.
4. Admin can override attendance; override is audited with Admin identity.
5. On status change that LinkedContacts should see, system enqueues re-notification to active (non-frozen) LinkedContacts.
6. While student is frozen, staff can still mark attendance; LinkedContact attendance summary APIs return 403 or omit that child.
7. [edge case] No ClassTeacher assigned for the day → submit rejected unless Admin temporarily assigns ClassTeacher.
8. [edge case] Student admitted mid-year: prior days without records show as unmarked/N/A, not false Present.
9. [edge case] Correction after notify still audits and re-notifies on status change.

## Screens
| Screen | Route | Platform | Components | AC |
|--------|-------|----------|------------|-----|
| Teacher mark day | `/teacher/attendance` | Mobile (Teacher tab) | AppShell mobile-tabs, `DatePickerRow`, `AttendanceStudentRow`, SegmentedControl P/A/L, SubmitBar, Banner (no ClassTeacher), LoadingState, ErrorState, Toast | 1–3, 7–9 |
| Parent summary | `/parent/attendance` | Mobile (LinkedContact stack) | ChildSwitcherChip, AttendanceSummaryList, AttendanceDayRow, EmptyState, Banner (frozen), pull-to-refresh | 5–6 |
| Admin override | `/admin/attendance` | Admin web | AppShell, FieldSelect (class + date), DataTable, status control, Dialog confirm, audit toast, ErrorState | 4, 9 |
| ClassTeacher assign | `/admin/assignments` | Admin web | Existing assignments UI — linked from AC 7 errors only | 7 |

Screen map detail: `gothamFiles/design/F6/screen-map.md`.

## Edge Cases & Error States
- 7–9. [edge case] Substitute, late admission, re-notify
- [note] Old push still on device — client refresh on open

## Security
- [x] Auth required: Y — ClassTeacher write; Admin override; LinkedContact read
- [x] Auth scope: class ownership / admin / linked student
- [x] Input fields at risk: status enums, dates
- [x] Sensitive data in response: Y — attendance status
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: Y — last-write-wins with audit, or optimistic lock on day record

## Architecture class
- Class: fan-out
- Peak load (this feature): one class submit (~40 students × ~2 LinkedContacts) per period
- Write path (planned): attendance day persist + in-app re-notify signal (no push provider v1)
- Read path (planned): REST parent attendance summary poll
- ADR required: N — school-scale; ADR-001 covers CF Worker + KV/D1

## Non-functional
- p95 latency target: < 400 ms submit/list
- Sustained write rate: class-sized bursts, not continuous msg/s
- Fan-out ceiling: one class/division LinkedContacts
- Degradation: frozen contacts skipped; staff mark still succeeds
- Load test stub: none at school scale

## Feature flag
- Required: N

## Out of Scope (this feature)
- Period-level attendance
- Leave application workflow (F11) beyond status enum value

## Risk
- Level: medium
