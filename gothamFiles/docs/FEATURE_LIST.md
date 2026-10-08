# ClassSync — Feature List

> Single-school · DPDP-strict · Tower-phased 2026-07-16 (F17 added 2026-07-26; F18–F21 parent home grill 2026-07-29; F22 dropped 2026-08-05 — design change is not a product feature; **F26 added 2026-08-31** — teacher mobile dashboard, retroactive spec after ad-hoc ship)  
> **Note:** 24 features (>8) — enterprise ceremony; build by milestone, not all at once. F24 added 2026-08-27 (M4 jackpot). F25 added 2026-08-27 (M3 smart segments).

| ID | Name | Type | Milestone | Risk | Depends | One-line |
|----|------|------|-----------|------|---------|----------|
| F1 | Foundation / project scaffold | foundation | M0 | low | — | Monorepo scaffold: RN mobile, React admin, Hono on Cloudflare, D1/KV/R2, i18n (EN+ML) wiring, CI smoke |
| F2 | Auth & sessions | product | M1 | medium | F1 | Login, logout, password reset; secure session for Admin / Teacher / LinkedContact |
| F3 | RBAC & dual-role mode | product | M1 | high | F2 | Roles Admin/Teacher/LinkedContact; explicit Teacher↔LinkedContact mode switch; hard session boundary |
| F4 | Admin roster & linkage | product | M1 | high | F3 | Provision students, LinkedContacts, StudentLinks, PrimaryGuardian-at-create, classes/divisions/subjects, ClassTeacher, TeachingAssignments |
| F5 | LinkedContact child switcher & dashboard shell | product | M1 | medium | F4 | Child switcher (2×2 + search when N>3) + parent dashboard shell |
| F6 | Daily attendance | product | M1 | medium | F4 | ClassTeacher marks daily attendance; ClassTeacher+Admin corrections; audit + re-notify |
| F7 | Subject chat | product | M1 | medium | F4 | Latent thread per Student×Subject; either side starts; TeachingAssignment scope; freeze blocks contacts |
| F8 | ClassTeacher class announce | product | M1 | low | F4 | ClassTeacher announces to main class/division only |
| F9 | Marks & reports publish | product | M1 | medium | F4 | TeachingAssignment draft marks/reports; LinkedContacts see only after Publish |
| F10 | Admin announcements | product | M2 | low | F4 | Admin → school / class / division / student / teachers; skip frozen contacts (parents) or inactive teachers |
| F23 | Announcement custom groups | product | M3 | medium | F10 | Reusable mixed groups (e.g. event committees) — planned |
| F11 | Leave applications | product | M2 | medium | F6, F19 | LinkedContact multi-day + future planned leave; ClassTeacher approves; Admin override; sync attendance; calendar entry via F19 |
| F12 | School calendar & teacher notes | product | M2 | low | F4 | Official school/class events for LinkedContacts; teacher private notes never parent-facing |
| F13 | Extra services opt-in | product | M2 | low | F4 | Admin publishes service; opt-in + capacity + waitlist; payment offline/Admin |
| F14 | Fees & payments | product | M3 | high | F4 | Parent school fees via **Razorpay** + Admin cash; payer recorded. ClassSync ₹100–500/student license = offline invoice/NEFT (not in-app) |
| F25 | Smart announcement segments | product | M3 | medium | F10,F14 | Dynamic audiences (v1: overdue fees) → one-click parent reminders; preview counts; F14 fees CTA |
| F15 | Bus roster & requests | product | M3 | medium | F4 | Bus-enrolled only: route/stop/status; request bus/route/stop; Admin approve; **no live GPS** |
| F16 | AI progress assistant | product | M4 | high | F5,F6,F9,F20 | Parent-invoked AI; PrimaryGuardian AI consent; no names/IDs to provider; scrubbed generic signals |
| F24 | Admin AI copilot | product | M4 | high | F2,F3,F4,F10,F16 | Admin web voice+chat copilot; on-device STT/intent; proposal→approve→execute; no names in model; F10 draft v1; **spike: F24-spike.md** |
| F17 | Appearance theme switcher | product | M2 | low | F5 | User-selectable **light / dark** on mobile (persist); default light; dark remapped alternate; admin web light-first |
| F18 | Parent home briefing | product | M2 | medium | F5,F6,F19,F20,F21 | Compose live home: today attendance, defined-exam marks total, latest 3 announces; taps deep-link; no hollow homework/timetable until teacher publish exists; layouts on F5 shell |
| F19 | Parent attendance glass calendar | product | M2 | medium | F6 | Month calendar; borders present/leave/absent/unmarked; future bare+tappable; entry to F11 leave |
| F20 | Exam catalog & marks compare | product | M2 | high | F4,F9 | Admin-named school-year defined exams; subject teacher defined + structured ad-hoc publish; parent modal/compare; ad-hoc auto Marks announce |
| F21 | Parent announce inbox | product | M2 | medium | F8,F20 | Full announce list (newest first); search; chips All/General/Marks; home teaser via F18 |
| F26 | Teacher dashboard (mobile) | product | M2 | medium | F3,F4,F6,F7,F8,F9 | Teacher mode home: class selector, today attendance, performance charts, attention list, schedule teaser, quick actions; `GET /v1/teacher/dashboard` |

## Milestone intent (Tower)

| Milestone | Goal |
|-----------|------|
| **M0** | Cave scaffold (F1) |
| **M1** | Trust + daily habit: roster, auth, dual-role, attendance, subject chat, class announce, marks publish |
| **M2** | School ops + parent home: Admin announce, leave, calendar, services, theme (F17), **home briefing (F18), attendance calendar (F19), exam catalog/compare (F20), announce inbox (F21), teacher dashboard (F26)** |
| **M3** | Money & transport: fees, **fee reminder segments (F25)**, bus requests |
| **M4** | AI suite (jackpot): parent progress (F16) then Admin privacy-first copilot (F24); consent/retention NFR + legal review before ship |

### M2 parent-home build order (grill 2026-07-29; F22 dropped 2026-08-05)

**F20 → F21 → F19 → F11 → F18** (data/types next; home composes last). Visual/layout work stays in design system / existing screens — not a product F-id.

## Platform baseline

- Auth (F2) and RBAC/dual-role (F3) included — required by saas-web profile + roles in brief.
- Design system phase required (mobile + admin UI).

## Domain associations

| Join / entity link | Features | Notes |
|--------------------|----------|-------|
| Student ↔ Class/Division | F4, F6, F8, F10 | Roster anchor |
| Student ↔ LinkedContact (StudentLink, PrimaryGuardian) | F4, F5, F7, F8, F14, F18–F21 | Freeze on link affects F7/F8/F21 delivery |
| Teacher ↔ ClassTeacher (class+division) | F4, F6, F8, F11 | F8 publish; F11 approve |
| Teacher ↔ TeachingAssignment (subject) | F7, F9, F20 | Chat + marks + defined/ad-hoc publish |
| Student × Subject (latent chat thread) | F7 | Per-pair thread |
| School-year ↔ DefinedExam (Admin-named) | F20 | School-wide catalog; teachers pick exam on defined publish |
| MarksEntry ↔ DefinedExam \| ad-hoc (`exam_id` null) | F9, F20 | Ad-hoc auto-posts Marks-typed announce (F21) |

## Domain workflows

| Workflow | States / steps | Features |
|----------|----------------|----------|
| Auth + mode | login → mode (Admin / Teacher / LinkedContact) | F2, F3 |
| Attendance day | draft mark → submit → correction + audit | F6 |
| Subject chat | ensure thread → send → freeze deny | F7 |
| Class announce | ClassTeacher publish → LinkedContact feed (skip frozen) | F8 |
| Marks publish | draft → publish → parent read | F9 |
| Defined exam marks | Admin names exam → teacher publish per exam → parent total/modal/compare | F20, F18 |
| Ad-hoc marks | subject teacher structured publish (`exam_id` null) → auto Marks announce | F20, F21 |
| Leave | calendar/range apply (incl. future) → ClassTeacher approve → Admin override | F11, F19 |
| Parent home | active child → briefing cards → deep-link | F18 |
| Teacher dashboard | select division → overview + quick actions → deep-link | F26 |

## Entity surfaces

| Surface pattern | Features | Notes |
|-----------------|----------|-------|
| Roster list/search/filter (admin) | F4 | Students, contacts, classes |
| Child switcher + dashboard shell | F5 | Parent mobile shell |
| Parent home briefing | F18 | Live compose over F6/F19/F20/F21 |
| Teacher mobile dashboard | F26 | Aggregate read over F6/F7/F8/F9; default Teacher tab |
| Attendance mark grid | F6 | ClassTeacher day view |
| Parent attendance glass calendar | F19 | Month view + leave entry |
| Chat thread list + message stream | F7 | Teacher + parent |
| Announcement list + compose | F8, F10, **F25** | Class vs school scope; **operational segments** |
| Parent announce inbox | F21 | Search + All/General/Marks |
| Marks/report list + publish | F9, F20 | Draft vs published; exam vs ad-hoc |
| Admin defined-exam catalog | F20 | School-year ordered named exams |
| Parent marks modal + subject compare | F20, F18 | Previous / current / subject-wise; ≤3 exams |

## Role actions

| Role | Can | Cannot | Features |
|------|-----|--------|----------|
| Admin | Roster CRUD, linkage, school-wide announce, **staff announce**, **fee-overdue segment announce (F25)**, fee override, **name/order defined exams**, **AI copilot (propose→approve)** | Impersonate parent chat as teacher; copilot auto-execute without approve | F4, F10, **F25**, F14, F20, F24 |
| Teacher | Mode Teacher; attendance (ClassTeacher); subject chat (assigned); class announce (ClassTeacher); **teacher dashboard home (F26)**; **read admin staff announcements**; **defined + ad-hoc marks publish (TeachingAssignment)** | See other classes' chats; publish school-wide; invent defined-exam names | F6, F7, F8, F9, F10, F20, **F26** |
| LinkedContact | Mode parent; child switcher; home briefing; calendar; published marks/compare; announce inbox; apply leave (multi-day/future) | Admin APIs; teacher attendance mark; invent exams | F5, F8, F9, F11, F18–F21 |

## Reporting & analytics

Deferred for v1 beyond per-feature lists (attendance day, marks publish, parent exam compare). School-wide analytics dashboard **None** — operational exports via Admin roster screens (F4) until a dedicated reporting feature is scoped.

## Feature architecture signals

| F-id | architecture_class | Peak signal | Notes |
|------|--------------------|-------------|-------|
| F6 | fan-out | class submit → LinkedContact re-notify | in-app refresh; no push provider v1 |
| F7 | realtime | ~100 concurrent; ~5 msg/s chat | KV message store; REST poll (no WS/SSE v1) |
| F8 | fan-out | class/division recipients | query-time delivery; skip frozen |
| F10 | fan-out | school / class / division / student / teachers; **F25 segment snapshot** | same store family as F8; Admin audience |
| F23 | fan-out | stored group → F10 send (student-only or teacher-only) | no dual fan-out v1; CRUD UI deferred |
| F20 | fan-out | ad-hoc marks → Marks announce | write via F20; inbox read via F21 |
| F21 | fan-out | inbox read of F8/F10/F20 | paginated REST + search/chips |

Other F-ids are `crud` (omit). School-scale — not 50k broadcast.

## Compliance & audit

| Control | Features | Notes |
|---------|----------|-------|
| DPDP consent / freeze | F4, F7, F8, F16, F20, F21, F24 | PrimaryGuardian; frozen LinkedContact deny; F24 no names in AI prompts |
| Audit on attendance correction | F6, F11 | Re-notify + log; leave approve may correct Present→Leave |
| Auth session boundary | F2, F3 | Mode switch hard boundary |
| Fee payer record | F14 | Razorpay + cash; retention per NFR |
| Marks publish audit | F9, F20 | Defined + ad-hoc; notify on visibility change |
