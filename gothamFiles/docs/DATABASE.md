# ClassSync — Database

> Cloudflare D1 (SQLite) · Drizzle ORM · single-school schema · no `tenant_id`

## 1. Entities

| Entity | Key fields | Types / notes | Feature |
|--------|------------|---------------|---------|
| `schools` | id, name, settings_json | TEXT PK, JSON settings | F1 |
| `users` | id, email, phone, password_hash, preferred_locale, status | TEXT PK; locale `en`\|`ml` | F2 |
| `user_capabilities` | user_id, capability | enum: Admin, Teacher, LinkedContact | F3 |
| `sessions` | id, user_id, mode, expires_at | mode nullable until F3 select | F2,F3 |
| `password_reset_tokens` | id, user_id, token_hash, expires_at, used_at | one-time | F2 |
| `teachers` | id, user_id, display_name | 1:1 user | F4 |
| `linked_contacts` | id, user_id, display_name | 1:1 user; no cross-contact PII in API | F4 |
| `students` | id, school_id, name, admission_no, class_id, division_id, status | soft deactivate | F4 |
| `student_links` | id, student_id, linked_contact_id, is_primary_guardian, status | many-to-many; one primary | F4 |
| `dpdp_consents` | id, student_link_id, purpose, accepted_at, revoked_at | purpose: processing, ai | F4,F16 |
| `classes` | id, school_id, name, grade | | F4 |
| `divisions` | id, class_id, name | | F4 |
| `subjects` | id, school_id, name | | F4 |
| `class_teachers` | id, teacher_id, class_id, division_id | one ClassTeacher per class/division | F4,F6,F8 |
| `teaching_assignments` | id, teacher_id, class_id, division_id, subject_id, starts_on, ends_on | scope for chat/marks | F4,F7,F9 |
| `attendance_days` | id, class_id, division_id, date, submitted_by, submitted_at | unique (class, division, date) | F6 |
| `attendance_records` | id, attendance_day_id, student_id, status | enum present/absent/leave/unmarked | F6 |
| `attendance_audit` | id, record_id, old_status, new_status, actor_id, reason | append-only | F6 |
| `chat_threads` | id, student_id, subject_id, status | unique (student, subject) | F7 |
| `chat_messages` | id, thread_id, sender_user_id, body, created_at | text only v1 | F7 |
| `announcements` | id, author_user_id, scope, title, body, published_at | scope: school/class/division/student | F8,F10 |
| `announcement_targets` | announcement_id, class_id, division_id, student_id | nullable FKs per scope | F10 |
| `calendar_events` | id, title, starts_at, ends_at, scope, published | official events | F12 |
| `teacher_calendar_notes` | id, teacher_id, date, note | private — never exposed to LinkedContact | F12 |
| `leave_applications` | id, student_id, linked_contact_id, from_date, to_date, reason, status | status pending/approved/rejected | F11 |
| `extra_services` | id, title, capacity, status, **fee_amount_paise** (nullable) | null = free; payment via F14 | F13,F14 |
| `service_enrollments` | id, service_id, student_id, linked_contact_id, status | waitlist support; no payment columns — due in F14 | F13 |
| `fee_dues` | id, student_id, amount_paise, fine_paise, status, due_date, **source_type**, **source_id**, title | `source_type`: `manual` \| `service`; `source_id` = service_id when service; UNIQUE open due per (student_id, source_type, source_id) | F14 |
| `fee_payments` | id, fee_due_id, payer_linked_contact_id, amount_paise, channel, external_ref, **recorded_by_user_id**, **recorded_at**, note | channel `razorpay` \| `cash`; partial payments allowed | F14 |
| `webhook_events` | id, provider, event_id, processed_at | idempotency | F14 |
| `bus_routes` | id, name, status | no GPS coords | F15 |
| `bus_stops` | id, route_id, name, sequence | | F15 |
| `student_bus_enrollments` | id, student_id, route_id, stop_id, status | bus-enrolled flag | F15 |
| `bus_requests` | id, student_id, type, payload_json, status | dedupe open per student+type | F15 |
| `marks_reports` | id, assignment_id, student_id, status, published_at | draft until publish | F9 |
| `marks_report_files` | id, report_id, r2_key, mime | R2 pointer | F9 |
| `ai_invocations` | id, student_id, linked_contact_id, prompt_hash, response_summary, created_at | no child name in logs | F16 |
| `audit_events` | id, actor_user_id, action, entity_type, entity_id, meta_json | mode switch, consent, overrides | F3+ |
| `feature_flags` | key, enabled, rollout_json | e.g. ff_fees_razorpay | F14,F16 |
| `notifications_outbox` | id, user_id, payload_json, sent_at | push/email queue | F6+ |

## 2. Relationships (text ERD)

```
schools 1──* students, classes, subjects
users 1──* user_capabilities
users 1──0..1 teachers | linked_contacts
students *──* linked_contacts via student_links (is_primary_guardian on link)
students *──1 classes, *──1 divisions
class_teachers: teachers *──1 (class, division)
teaching_assignments: teachers *──* (class, division, subject)
students + subjects → chat_threads 1──* chat_messages
students 1──* attendance_records (via attendance_days)
students 1──* fee_dues 1──* fee_payments
students 0..1 student_bus_enrollments → bus_routes → bus_stops
student_links 1──* dpdp_consents (purpose)
```

**Invariants (DB + app):**
- Exactly one `is_primary_guardian = true` per active student.
- Student create + primary StudentLink in one transaction (F4 AC2).
- Freeze: set all `student_links.status = frozen` for student when primary consent revoked.

## 3. Migrations

**Tool:** Drizzle Kit → SQL files in `packages/db/migrations/`.

**Strategy:**
- Forward-only migrations; never edit applied migration files.
- Local: `wrangler d1 migrations apply classsync-dev --local`
- Staging/prod: CI applies on deploy after backup snapshot (D1 export).
- Seed: `packages/db/seed/dev.ts` — one school, sample Admin/Teacher/LinkedContact, minimal roster for smoke tests.

## 4. Seed data

| Environment | Contents |
|-------------|----------|
| **dev** | 1 school, 1 admin, 2 teachers, 3 linked contacts, 5 students, assignments |
| **test** | ephemeral D1 per test run (see TEST_STRATEGY) |
| **staging** | anonymised copy or manual seed — no real child PII |

## 5. Query access patterns

| Entity | Access pattern | Source |
|--------|----------------|--------|
| users | `WHERE email = ?` login | F2 |
| sessions | `WHERE id = ? AND expires_at > now` | F2 |
| student_links | `WHERE linked_contact_id = ? AND status = active` child switcher | F5 |
| student_links | `WHERE student_id = ? AND is_primary_guardian = 1` | F4 |
| students | `WHERE class_id = ? AND division_id = ?` roster | F4,F6 |
| attendance_days | `WHERE class_id, division_id, date = ?` | F6 |
| attendance_records | `WHERE student_id = ? ORDER BY date DESC` | F5,F6 |
| chat_messages | `WHERE thread_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?` | F7 |
| chat_threads | `WHERE student_id = ?` | F7 |
| teaching_assignments | `WHERE teacher_id = ? AND ends_on >= today` | F7,F9 |
| announcements | target join + `published_at DESC` cursor | F8,F10 |
| leave_applications | `WHERE student_id = ? AND status = pending` | F11 |
| fee_dues | `WHERE student_id = ? AND status != paid` | F14 |
| fee_payments | `WHERE fee_due_id = ?` idempotency | F14 |
| webhook_events | `WHERE provider, event_id = ?` | F14 |
| student_bus_enrollments | `WHERE student_id = ?` | F15 |
| bus_requests | open request per student+type dedupe | F15 |
| marks_reports | `WHERE student_id = ? AND status = published` | F9 |
| dpdp_consents | `WHERE student_link_id = ? AND purpose = ai AND revoked_at IS NULL` | F16 |
| audit_events | `WHERE entity_type, entity_id ORDER BY created_at DESC` | compliance |

## 6. Indexes

| Entity | Columns | Type | Reason |
|--------|---------|------|--------|
| users | email | UNIQUE | login lookup |
| users | phone | UNIQUE | alt login (nullable) |
| sessions | user_id | INDEX | list/revoke sessions |
| sessions | expires_at | INDEX | cleanup |
| student_links | linked_contact_id, status | COMPOSITE | child switcher (F5) |
| student_links | student_id, is_primary_guardian | COMPOSITE | primary lookup |
| students | class_id, division_id | COMPOSITE | roster by class |
| students | school_id, status | COMPOSITE | active students |
| class_teachers | class_id, division_id | UNIQUE | one ClassTeacher |
| teaching_assignments | teacher_id, ends_on | COMPOSITE | active assignments |
| teaching_assignments | class_id, division_id, subject_id | COMPOSITE | scope check |
| attendance_days | class_id, division_id, date | UNIQUE | one sheet per day |
| attendance_records | student_id, attendance_day_id | COMPOSITE | student history |
| chat_threads | student_id, subject_id | UNIQUE | one thread |
| chat_messages | thread_id, created_at | COMPOSITE | cursor pagination |
| announcements | published_at | INDEX | feed sort |
| leave_applications | student_id, status | COMPOSITE | open apps |
| fee_dues | student_id, status | COMPOSITE | parent fees view |
| fee_payments | fee_due_id | INDEX | payment lookup |
| webhook_events | provider, event_id | UNIQUE | idempotency |
| student_bus_enrollments | student_id | UNIQUE | bus module gate |
| bus_requests | student_id, type, status | COMPOSITE | dedupe open |
| marks_reports | student_id, status | COMPOSITE | published marks |
| dpdp_consents | student_link_id, purpose | COMPOSITE | consent check |
| audit_events | entity_type, entity_id, created_at | COMPOSITE | audit trail |

**Cross-module note:** Modular monolith shares one schema — acceptable. No module bypasses repository layer for another module's tables.

**Orphan check:** Every entity maps to F1–F16; no extra tables beyond platform (sessions, audit, flags, notifications).
