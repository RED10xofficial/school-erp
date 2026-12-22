# ClassSync — Feature Status Checklist

Compares the planned **School–Parent App Feature Catalogue** (`School_Parent_App_Feature_Catalogue.md`) against what is actually built in this repo.

- **As of:** 21 December 2026 (branch `dev`; F20 and F21 finished and committed on 21 December, which completes milestone M2; F14 fees built the same day and put on hold because Razorpay is missing. Earlier text below was written against commit `b9e348d`, plus uncommitted work from 21 December: the security/DPDP hardening pass, F21 search and filters, guardian flags (1.6), and staff handover (1.10, 7.10) — see "Changes on 21 December 2026" below)
- **Sources checked:** `project-status.yml` (feature ledger), `ROADMAP.md`, `featurelist.md`, git history, and the code in `apps/api`, `apps/admin`, `apps/mobile`, `packages/i18n`.
- **F-ids** refer to the project's own feature IDs (F1–F27) in `project-status.yml`.

## Status legend

| Mark | Meaning |
|---|---|
| ✅ Done | Built, demo approved and committed |
| 🟡 Partial | Some of the catalogue item is built; the rest is missing (gap noted) |
| 🔄 In progress | Code exists but is not yet demo approved and committed |
| ⏸ On hold | Built and committed, but blocked on something outside the code (reason noted) |
| 📝 Planned | Has an F-id and a spec/PRD, but no code yet |
| ⬜ Not started | Not in the codebase and no F-id yet |
| ⚠️ Differs | Built differently from the catalogue, or conflicts with it — needs a decision |
| 🚫 Out of scope | Excluded by a recorded project decision |

## Summary

| Status | Count |
|---|---|
| ✅ Done | 22 |
| 🟡 Partial | 39 |
| 🔄 In progress | 5 |
| ⏸ On hold | 5 |
| 📝 Planned | 1 |
| ⬜ Not started | 156 |
| ⚠️ Differs | 10 |
| 🚫 Out of scope | 2 |
| **Total catalogue items** | **240** |

About 30% of catalogue items are fully or partly built (22 done + 39 partial + 5 in progress + 5 on hold).

Built so far is mostly the **P0/P1 communication core**: sign-in and roles, roster, attendance, subject chat, announcements, leave, calendar, marks publish, parent home and teacher home. Fees (F14) is built but on hold because Razorpay is missing (a dummy checkout stands in). Bus roster and requests (F15) is done. Fee reminders to families with overdue fees (F25) are done. The AI helper (F16) is done with demo replies only; no real AI is connected. The admin AI copilot (F24) is built with fixed rules only and is on hold, to be reworked later. Timetable, homework, PTM, the DPDP consent centre, documents, health, driver app and most P2/P3 items are not started.

### Project feature (F-id) status

| F-id | Feature | Ledger status | Notes |
|---|---|---|---|
| F1 | Foundation / scaffold (RN + React admin + Hono/Cloudflare, EN+ML) | ✅ Done | |
| F2 | Auth & sessions | ✅ Done | Password login, not OTP (see §1) |
| F3 | RBAC & dual-role mode | ✅ Done | |
| F4 | Admin roster & linkage | ✅ Done | |
| F5 | Child switcher & dashboard shell | ✅ Done | |
| F6 | Daily attendance | ✅ Done | |
| F7 | Subject chat | ✅ Done | |
| F8 | Class teacher class announcement | ✅ Done | |
| F9 | Marks & reports publish | ✅ Done | |
| F10 | Admin announcements | ✅ Done | |
| F11 | Leave applications | ✅ Done | |
| F12 | School calendar & teacher notes | ✅ Done | |
| F13 | Extra services opt-in | ✅ Done | |
| F17 | Appearance theme switcher (light/dark) | ✅ Done | Demo approved 2026-09-03 |
| F18 | Parent home briefing | ✅ Done | Demo approved 2026-09-03. Class rank → band change on 2026-12-21 is uncommitted. |
| F19 | Parent attendance calendar | ✅ Done | |
| F20 | Exam catalog & marks compare | ✅ Done | Finished 2026-12-21: AC 1–5 tested (API 8 tests), admin reorder (move up/down), duplicate-name and order checks, delete fixed, Malayalam strings added. |
| F21 | Parent announcement inbox | ✅ Done | Finished 2026-12-21: paging, search, All/General/Marks filter; home card now shows the latest 3 from the same list (school notices included). |
| F26 | Teacher dashboard (mobile) | ✅ Done | |
| F14 | Fees & payments (Razorpay) | ⏸ On hold | **Razorpay missing.** Built 2026-12-21 with a dummy checkout popup: dues, fines, automatic late fee after the due date, cash and test online payments, admin Fees page, parent Fees tab, service fees. Needs Razorpay keys, signature check and webhook before go-live. |
| F15 | Bus roster & requests | ✅ Done | M3. Built 2026-12-22: routes, stops with times, route status (normal/delayed/not running), rider roster, parent requests (join, change stop/route, new stop, leave) with admin approve/reject. No GPS. API 9 tests, mobile UI test, browser-checked. Demo approved 2026-12-22. |
| F25 | Smart announcement segments / fee reminders | ✅ Done | M3. Built 2026-12-22: new announcement audience "Students with overdue fees" (filter by class, division, minimum days overdue) with a count preview, and a **Send fee reminder** button on the Fees page. In-app notice only; no push/SMS and no automatic sending. API 13 tests, browser-checked in EN and ML. Demo approved 2026-12-22. |
| F16 | AI progress assistant | ✅ Done | M4. Built 2026-12-22: school switch (off by default), primary-guardian AI consent, names removed before the AI step, admin AI helper page, parent AI helper tab with four fixed topics. **No real AI connected**: fixed-rule demo replies, refused in production. API 25 tests; admin page browser-checked; phone screen not yet seen on a device. Demo approved 2026-12-22. |
| F24 | Admin AI copilot | ⏸ On hold | **To be reworked later; no real AI connected.** M4. Built 2026-12-22: chat page for the office, off by default. Answers four questions with counts and drafts announcements, fee reminders and calendar entries; nothing is sent until the admin approves. Requests naming a person are refused. Fixed rules stand in for AI, refused in production. No voice. API 52 tests, browser-checked in EN and ML. Not demo approved. |
| F23 | Announcement custom groups | ✅ Done | Built 2026-12-22: admin **Groups** tab on Announcements (named student lists, up to 500 students) and a "Custom group" audience with a reach count. Students only, no teacher groups. Parents never see the group name. API 9 tests, browser-checked in EN and ML. Demo approved 2026-12-22. |
| F27 | Bulk import from a spreadsheet | 🔄 In progress | Built 2026-12-22: admin **Import** page. Checks every row first, then adds students with up to two guardians, or teachers. Siblings share one parent account; running a file again skips people already added; the office downloads one-time passwords. CSV only, 200 rows per file. API 12 tests, file reader 5 tests, browser-checked in EN and ML. Awaiting demo approval and commit. |
| F22 | Mobile liquid-glass redesign | 🚫 Dropped | Done as design work, not a feature |

---

## 1. Accounts, roles and family setup

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 1.1 | Login with mobile number + OTP (no passwords) | P0 | ⚠️ Differs | F2 | Built as password login + forgot/reset password. No OTP. |
| 1.2 | One person, many roles (Staff/Parent switch) | P0 | ✅ Done | F3 | Mode-select screen (Teacher mode / Parent mode). |
| 1.3 | Multiple children per parent, child switcher | P0 | ✅ Done | F5 | Child picker sheet + carousel on home. |
| 1.4 | Children in different schools, one parent account | Later | 🚫 Out of scope | — | Single-school only (locked decision). |
| 1.5 | Multiple guardians per child | P0 | ✅ Done | F4 | Many linked contacts per student. |
| 1.6 | Guardian flags: consenting, fee payer, pickup, restricted | P0 | 🔄 In progress | F4 | All four flags built and tested 2026-12-21 (admin student page → Guardians). Restricted guardians lose all app access to the child. Awaiting demo approval and commit. |
| 1.7 | Gulf/NRI support (time zones, international numbers) | P1 | ⬜ Not started | — | |
| 1.8 | Class/subject teacher assignments per year and section | P0 | ✅ Done | F4 | Class teachers + teaching assignments (with end dates). |
| 1.9 | Academic year rollover | P1 | ⬜ Not started | — | |
| 1.10 | Staff onboarding/offboarding (revoke access, hand over threads) | P0 | 🔄 In progress | F4, F7 | Deactivation removes access and ends all sessions; since 2026-12-21 a teacher with classes must be handed over to a replacement first (classes, class-teacher role and parent chats move). Built and tested; awaiting demo approval and commit. |
| 1.11 | Bulk import from Excel / existing ERP | P0 | 🔄 In progress | F27 | Built 2026-12-22: students with guardians, and teachers, from a CSV saved out of Excel. No direct .xlsx or ERP connection; no other staff types. Awaiting demo approval and commit. |
| 1.12 | Language choice: English / Malayalam | P0 | ✅ Done | F1 | `packages/i18n` en + ml, mobile and admin. |
| 1.13 | Accessibility: large text, screen-reader labels, voice notes | P1 | 🟡 Partial | F1 | WCAG AA design tokens and touch targets; no voice notes, no dedicated large-text mode. |

## 2. Privacy and consent centre (DPDP)

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 2.1 | Privacy notice (EN + ML) before data collection | P0 | ⬜ Not started | — | |
| 2.2 | Verifiable parental consent (admission records / DigiLocker) | P0 | 🟡 Partial | F4 | Admin names a primary guardian; no verification flow or DigiLocker. |
| 2.3 | Separate consent toggles (core, photos, AI, marketing) | P0 | ⬜ Not started | (F16) | Only the AI consent exists (F16). |
| 2.4 | Withdraw consent as easily as giving it | P0 | 🟡 Partial | F4 | Admin can revoke primary consent → child access frozen. Parent self-service withdraw not built. |
| 2.5 | Consent log per guardian (notice version, timestamp) | P0 | ⬜ Not started | — | |
| 2.6 | "My data" view | P1 | ⬜ Not started | — | |
| 2.7 | Correction requests | P1 | ⬜ Not started | — | |
| 2.8 | Erasure request when child leaves | P2 | ⬜ Not started | — | |
| 2.9 | Nominee for parent's data | P2 | ⬜ Not started | — | |
| 2.10 | Grievance / data request tracker | P1 | ⬜ Not started | — | |
| 2.11 | Per-event photo consent | P1 | ⬜ Not started | — | |
| 2.12 | Audit log of who viewed/changed which record | P0 | 🟡 Partial | F4, F6, F7, F9 | Audit records for roster, attendance, marks and chat changes; since 2026-12-21 also account deactivations and password resets. No admin screen to view them; record *views* not logged; records expire after 90 days. |
| 2.13 | Retention settings per data type | P0 | ⬜ Not started | — | |
| 2.14 | Breach response runbook | P0 | ⬜ Not started | — | |

## 3. Home screen and notifications

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 3.1 | Parent "Today" card per child | P1 | 🟡 Partial | F18 | Shows attendance, marks, announcements. No homework, bus, events or fees due yet. |
| 3.2 | Teacher home (timetable, pending marks, leave, messages) | P1 | 🟡 Partial | F26 | Class snapshot: attendance, performance, students needing attention, schedule, announcements, quick actions. No real timetable. |
| 3.3 | Unified notification inbox with filters | P1 | 🟡 Partial | F21 | Announcements only (search + All/General/Marks filter, F21 done). Fees, transport and other alerts are not in it. |
| 3.4 | Priority levels (emergency with sound/SMS) | P1 | ⬜ Not started | — | |
| 3.5 | Quiet hours | P1 | ⬜ Not started | — | |
| 3.6 | Notification preferences per category | P1 | ⬜ Not started | — | |
| 3.7 | SMS fallback | P1 | ⬜ Not started | — | |
| 3.8 | WhatsApp channel (opt-in) | Later | ⬜ Not started | — | |

> **Note:** No push-notification delivery exists yet. Attendance changes only queue a "re-notify" marker; nothing sends it to a phone.

## 4. Announcements and circulars

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 4.1 | Broadcast to school, grade, section, bus route, club, custom list | P1 | 🟡 Partial | F8, F10, F23, F25 | School, class, division, one student, all teachers, one teacher, students with overdue fees, custom student list (F23). A bus route or club can be saved as a custom list by hand; neither is a built-in audience. |
| 4.2 | Attachments (PDF, images, video links) | P1 | ⬜ Not started | — | |
| 4.3 | Read receipts + "who hasn't read" | P1 | ⬜ Not started | — | |
| 4.4 | Acknowledge button | P1 | ⬜ Not started | — | |
| 4.5 | Scheduled sending | P1 | ⬜ Not started | — | |
| 4.6 | AI auto-translate to Malayalam | P3 | ⬜ Not started | — | |
| 4.7 | Emergency broadcast | P1 | ⬜ Not started | — | |
| 4.8 | Circular archive, searchable | P1 | ✅ Done | F21 | Keyword search (title, body, teacher), All/General/Marks filter and paging; teacher and school notices together. |
| 4.9 | Pinned notices | P1 | ⬜ Not started | — | |

## 5. School calendar and events

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 5.1 | Academic calendar | P1 | ✅ Done | F12 | Admin publishes; parents and teachers view. |
| 5.2 | Kerala holidays preloaded | P1 | ⬜ Not started | — | |
| 5.3 | Class-level calendar (tests, deadlines, trips) | P1 | 🟡 Partial | F12 | Teachers have private calendar notes only; not shared with parents. |
| 5.4 | Sync to phone calendar | P1 | ⬜ Not started | — | |
| 5.5 | Event reminders | P1 | ⬜ Not started | — | |
| 5.6 | Event pages (dress code, what to bring, venue) | P1 | 🟡 Partial | F12 | Event title, time and details; no structured dress code / bring list. |
| 5.7 | RSVP | P2 | ⬜ Not started | — | |
| 5.8 | Permission slips with consent and payment | P2 | ⬜ Not started | — | |
| 5.9 | Volunteer sign-up | Later | ⬜ Not started | — | |
| 5.10 | Change/cancellation alerts | P1 | ⬜ Not started | — | |

## 6. Timetable and daily schedule

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 6.1 | Class timetable | P1 | ⬜ Not started | — | Parent home "Timetable" shortcut currently opens the calendar. |
| 6.2 | Teacher's personal timetable | P1 | ⬜ Not started | — | |
| 6.3 | Substitution alerts | P2 | ⬜ Not started | — | |
| 6.4 | Exam timetable and seating plan | P2 | ⬜ Not started | — | |
| 6.5 | Special schedule days | P2 | ⬜ Not started | — | |
| 6.6 | "What to bring tomorrow" | P1 | ⬜ Not started | — | |

## 7. Teacher–parent communication

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 7.1 | One-to-one chat per child | P1 | ✅ Done | F7 | One thread per child per subject. |
| 7.2 | No phone numbers shown; masked calling | P1 | 🟡 Partial | F7 | Numbers not shown; no masked calling. |
| 7.3 | Teacher office hours | P1 | ⬜ Not started | — | |
| 7.4 | Class group, announcement-only | P1 | 🟡 Partial | F8 | Class announcements (one-way) cover this; no group thread. |
| 7.5 | Voice notes, images, documents | P1 | ⬜ Not started | — | Text only. |
| 7.6 | Quick reply templates | P1 | ⬜ Not started | — | |
| 7.7 | AI message drafts | P3 | ⬜ Not started | — | |
| 7.8 | Escalate to principal | P1 | ⬜ Not started | — | |
| 7.9 | Report / block abuse | P1 | ⬜ Not started | — | |
| 7.10 | Threads move to new teacher | P1 | 🔄 In progress | F7 | Comes with the 1.10 handover: the replacement reads full history and replies; parents see the new teacher. Awaiting demo approval and commit. |
| 7.11 | Chat retention limits and export | P1 | ⬜ Not started | — | |
| 7.12 | Do-not-disturb on Sundays/holidays | P1 | ⬜ Not started | — | |

## 8. Parent–teacher meetings (PTM)

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 8.1 | PTM schedule per class | P2 | ⬜ Not started | — | |
| 8.2 | Parents book slots | P2 | ⬜ Not started | — | |
| 8.3 | Video call option | Later | ⬜ Not started | — | |
| 8.4 | Waiting-queue view | Later | ⬜ Not started | — | |
| 8.5 | Meeting notes and action points | P2 | ⬜ Not started | — | |
| 8.6 | Parent attendance at PTM | P2 | ⬜ Not started | — | |

## 9. Attendance

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 9.1 | Daily attendance by class teacher | P1 | ✅ Done | F6 | Tap list; corrections logged. |
| 9.2 | Period-wise attendance | P2 | ⬜ Not started | — | |
| 9.3 | Automatic "absent today" alert | P1 | 🟡 Partial | F6 | Re-notify is queued, but no push/SMS is actually sent. |
| 9.4 | Late-arrival marking and alert | P1 | ⬜ Not started | — | |
| 9.5 | Monthly percentage and calendar view | P1 | ✅ Done | F19 | Present / leave / absent / not marked. |
| 9.6 | Low-attendance warning | P2 | ⬜ Not started | — | |
| 9.7 | Early pickup / gate pass | P2 | ⬜ Not started | — | |
| 9.8 | Staff attendance | Later | ⬜ Not started | — | |

## 10. Leave requests

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 10.1 | Parent applies (dates, half/full day, reason, medical cert) | P1 | 🟡 Partial | F11 | Single/multi-day and future leave with reason. No half-day, no certificate upload. |
| 10.2 | Class teacher approves/rejects/asks for details | P1 | ✅ Done | F11 | Approve/reject; no "ask for details" state. |
| 10.3 | Long leave routed to principal | P1 | 🟡 Partial | F11 | Admin can override any leave; no threshold-based routing. |
| 10.4 | Approved leave marks attendance as "leave" | P1 | ✅ Done | F11, F19 | Shown as leave in the attendance calendar. |
| 10.5 | Bus attendant list updated | P2 | ⬜ Not started | — | |
| 10.6 | Subject teachers notified | P1 | ⬜ Not started | — | |
| 10.7 | Leave history | P1 | ✅ Done | F11 | Parent leave list. |
| 10.8 | Staff leave with balances | P2 | ⬜ Not started | — | |
| 10.9 | Substitute teacher with temporary access | P2 | ⬜ Not started | — | |
| 10.10 | Relief driver assignment | P2 | ⬜ Not started | — | |
| 10.11 | Medical certificate privacy + auto-delete | P1 | ⬜ Not started | — | |

## 11. Homework and classwork

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 11.1 | Daily homework per subject | P1 | ⬜ Not started | — | Parent home "Homework" shortcut currently opens marks. |
| 11.2 | Digital diary (classwork summary) | P1 | ⬜ Not started | — | |
| 11.3 | Parent marks homework seen/done | P1 | ⬜ Not started | — | |
| 11.4 | Student submissions | P2 | ⬜ Not started | — | |
| 11.5 | Teacher comments on submissions | P2 | ⬜ Not started | — | |
| 11.6 | Missed-homework alerts | P2 | ⬜ Not started | — | |
| 11.7 | Holiday homework / project packs | P2 | ⬜ Not started | — | |
| 11.8 | Study material library | P2 | ⬜ Not started | — | |

## 12. Academic progress and exams

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 12.1 | Marks per test/assignment/exam per subject | P2 | ✅ Done | F9 | |
| 12.2 | Mobile marks entry grid | P2 | ✅ Done | F9 | Roster grid per assignment. |
| 12.3 | Bulk marks upload from Excel | P2 | ⬜ Not started | — | |
| 12.4 | Marks release control | P2 | 🟡 Partial | F9 | Teacher draft → publish. No admin/class-teacher approval step. |
| 12.5 | Subject trend graph | P2 | 🟡 Partial | F20 | Side-by-side table comparing up to 3 exams per subject (F20, done). No graph yet. |
| 12.6 | Topic/competency view | P2 | ⬜ Not started | — | |
| 12.7 | Class comparison in bands only (no ranks) | P2 | 🔄 In progress | F18 | Exact rank replaced by a broad band (Top 20% / Top 40%) on 2026-12-21; tested, not yet committed. |
| 12.8 | Teacher remarks per subject | P2 | 🟡 Partial | F9 | Reports published with marks; no structured per-subject remark. |
| 12.9 | Report cards (PDF, principal-approved) | P2 | ⬜ Not started | — | |
| 12.10 | Co-scholastic grades | P2 | ⬜ Not started | — | |
| 12.11 | Exam timetable, syllabus, hall tickets | P2 | 🟡 Partial | F20 | Admin exam catalog (names and order) only, done. No timetable, syllabus or hall tickets. |
| 12.12 | Re-evaluation request | Later | ⬜ Not started | — | |
| 12.13 | Board exam registration info | Later | ⬜ Not started | — | |

## 13. AI insights

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 13.1 | Monthly progress summary per child | P3 | 🟡 Partial | F16 | On demand (parent asks), not monthly. Demo replies only. |
| 13.2 | Subjects/topics needing care, with evidence | P3 | 🟡 Partial | F16 | Demo replies name subjects that need practice; topic-level detail not built. |
| 13.3 | Home-practice suggestions | P3 | ⬜ Not started | — | |
| 13.4 | "Talk to the teacher" prompt | P3 | ⬜ Not started | — | |
| 13.5 | Class insight: hardest topics | P3 | ⬜ Not started | — | |
| 13.6 | Students who may need support | P3 | 🟡 Partial | F26 | Teacher dashboard "students needing attention" (rule-based, not AI). |
| 13.7 | Question paper / worksheet drafts | P3 | ⬜ Not started | — | |
| 13.8 | Report card remark drafts | P3 | ⬜ Not started | — | |
| 13.9 | Lesson plan help | P3 | ⬜ Not started | — | |
| 13.10 | Teacher can hide/correct insights | P3 | ⬜ Not started | — | |
| 13.11 | School AI switch; parent opt-out per child | P3 | ✅ Done | F16 | School switch and per-child consent by the primary guardian. |
| 13.12 | Safeguards (pseudonymised, no training, no labels) | P3 | 🟡 Partial | F16, F24 | Names and contacts removed, bands instead of marks, request stopped if a name is left (F16). |

## 14. School transport

> The project decision for F15 is **bus roster and requests with no live GPS**. Catalogue items that need live tracking are marked ⚠️ Differs.

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 14.1 | Driver app: start/end trip, share location | P2 | ⚠️ Differs | — | No driver role; no GPS in F15 scope. |
| 14.2 | Use bus's AIS-140 GPS device | P2 | ⚠️ Differs | — | No GPS in F15 scope. |
| 14.3 | Live bus location for parents | P2 | ⚠️ Differs | — | No GPS in F15 scope. |
| 14.4 | ETA / "bus 2 stops away" alert | P2 | ⚠️ Differs | — | Needs GPS. |
| 14.5 | Boarding/drop confirmation by attendant | P2 | ⬜ Not started | — | |
| 14.6 | "Child not boarded" alert | P2 | ⬜ Not started | — | |
| 14.7 | Delay / breakdown / replacement bus alert | P2 | 🟡 Partial | F15 | Office sets a route status (delayed / not running) with a note; parents see it on the Bus tab. No push alert. |
| 14.8 | Admin live map; overspeed/deviation/SOS | P2 | ⚠️ Differs | — | Needs GPS. |
| 14.9 | Driver SOS button | P2 | ⬜ Not started | — | |
| 14.10 | Route, stop and pickup-time management | P2 | ✅ Done | F15 | Admin Bus page: routes, ordered stops, pickup and drop times, turn routes off. |
| 14.11 | Bus details for parents | P2 | 🟡 Partial | F15 | Route, stop, times and status on the parent Bus tab; no driver/masked call. |
| 14.12 | Document expiry reminders | P2 | ⬜ Not started | — | |
| 14.13 | Vidya Vahan registration help | P2 | ⬜ Not started | — | |
| 14.14 | Short location history, then deleted | P2 | ⚠️ Differs | — | No GPS collected. |
| 14.15 | Trip-wise attendance on bus | P2 | ⬜ Not started | — | |
| 14.16 | Opt in/out of transport, with fee change | P2 | 🟡 Partial | F15 | Join and leave requests built; no fee change yet (F14 on hold). |

## 15. Bus route requests

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 15.1 | Request a new stop/route (map pin) | P3 | 🟡 Partial | F15 | New-stop request as typed place name; no map pin (no GPS). |
| 15.2 | Change-of-stop request | P3 | ✅ Done | F15 | Change stop or route; two guardians asking the same share one request. |
| 15.3 | Demand map clustering requests | P3 | ⬜ Not started | — | |
| 15.4 | Approve / reject / waitlist with reasons | P3 | 🟡 Partial | F15 | Approve or reject with a note the family sees; no waitlist. |
| 15.5 | Parent sees new stop/time/fee and accepts | P3 | ⬜ Not started | — | |
| 15.6 | Route-change notices to affected parents | P3 | ⬜ Not started | — | |

## 16. Fees and payments

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 16.1 | Fee structure with heads | P2 | 📝 Planned | F14 | |
| 16.2 | Transport fee by distance slab | P2 | ⬜ Not started | — | |
| 16.3 | Concessions | P2 | ⬜ Not started | — | |
| 16.4 | Pay by UPI/card/net banking via gateway | P2 | ⏸ On hold | F14 | Razorpay missing; parents get a labelled test checkout until it is connected. |
| 16.5 | Multi-child checkout | P2 | ⬜ Not started | — | |
| 16.6 | Partial payments / instalments | P2 | ⏸ On hold | F14 | Partial cash payments built; no instalment plans. |
| 16.7 | Instant PDF receipts | P2 | ⬜ Not started | — | |
| 16.8 | Due-date reminders and late fees | P2 | ⏸ On hold | F14, F25 | Late fee added on its own after the due date (F14); the office can send reminders to overdue families (F25, built 2026-12-22). No automatic or before-due-date reminders. |
| 16.9 | Fee history and outstanding balance | P2 | ⏸ On hold | F14 | Built (parent Fees tab, admin Fees page, student profile). |
| 16.10 | Offline payments recorded | P2 | ⏸ On hold | F14 | Cash at office, built. |
| 16.11 | Refunds and adjustments | P2 | ⬜ Not started | — | |
| 16.12 | Defaulter reports (office only) | P2 | 🟡 Partial | F25 | Overdue students can be counted and reminded by class, division and days overdue; no defaulter report or export. |
| 16.13 | Tally export, daily collection report | P2 | ⬜ Not started | — | |
| 16.14 | Fee certificates for income tax | P2 | ⬜ Not started | — | |
| 16.15 | Other payments (exam, trip, books, uniform) | P2 | ⬜ Not started | — | |

## 17. Services marketplace (activities)

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 17.1 | School/approved providers list activities | P3 | 🟡 Partial | F13 | School-run optional services only; no outside providers. |
| 17.2 | Activities tab, browse by type/age | P3 | 🟡 Partial | F13 | Parent services list; no type/age filters. |
| 17.3 | Listing details (provider, fee, schedule, safety) | P3 | 🟡 Partial | F13 | Capacity and audience; no provider/safety credentials. |
| 17.4 | Enrol and pay in app, split settlement | P3 | 🟡 Partial | F13 | Opt-in + waitlist built; payment is offline only. |
| 17.5 | Promotional notification opt-in | P3 | ⬜ Not started | — | |
| 17.6 | Provider attendance/progress updates | Later | ⬜ Not started | — | |
| 17.7 | Provider verification records | P3 | ⬜ Not started | — | |
| 17.8 | Reviews from enrolled parents | Later | ⬜ Not started | — | |

## 18. Clubs, sports and achievements

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 18.1 | Clubs and houses | Later | ⬜ Not started | — | |
| 18.2 | Sports teams and results | Later | ⬜ Not started | — | |
| 18.3 | Kalolsavam / Sasthrolsavam / sports meet | Later | ⬜ Not started | — | |
| 18.4 | Achievements in child profile | Later | 🟡 Partial | F18 | Parent home shows an "activities" card, but data is seeded only — no entry screen. |
| 18.5 | Digital certificates | Later | ⬜ Not started | — | |

## 19. Photos and media

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 19.1 | Event gallery | P2 | ⬜ Not started | — | |
| 19.2 | Consent-based photo filtering | P2 | ⬜ Not started | — | |
| 19.3 | Downloads disabled, watermarked | P2 | ⬜ Not started | — | |
| 19.4 | Auto-delete galleries | Later | ⬜ Not started | — | |

## 20. Health and safety

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 20.1 | Emergency contacts per child | P1 | ⬜ Not started | — | |
| 20.2 | Allergy / critical medical alert | P2 | ⬜ Not started | — | |
| 20.3 | Medicine-at-school authorisation | Later | ⬜ Not started | — | |
| 20.4 | Sick-room visit note | Later | ⬜ Not started | — | |
| 20.5 | Authorised pickup persons with photo | P2 | ⬜ Not started | — | |
| 20.6 | Visitor log | Later | ⬜ Not started | — | |
| 20.7 | Emergency drill / incident notifications | P2 | ⬜ Not started | — | |
| 20.8 | Anti-bullying / safety concern reporting | P2 | ⬜ Not started | — | |

## 21. Canteen, store and other services

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 21.1 | Weekly canteen menu | Later | ⬜ Not started | — | |
| 21.2 | Canteen prepaid wallet | Later | ⬜ Not started | — | |
| 21.3 | Book and uniform orders | Later | ⬜ Not started | — | |
| 21.4 | Library | Later | ⬜ Not started | — | |
| 21.5 | Lost and found | Later | ⬜ Not started | — | |

## 22. Documents and certificates

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 22.1 | Request bonafide / TC / conduct / fee certificate | P2 | ⬜ Not started | — | |
| 22.2 | Track request, download signed PDF | P2 | ⬜ Not started | — | |
| 22.3 | Document vault per child | P2 | ⬜ Not started | — | |
| 22.4 | School handbook, rules, policies | P1 | ⬜ Not started | — | |
| 22.5 | Upload documents requested by school | P2 | ⬜ Not started | — | |

## 23. Admissions

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 23.1 | Online enquiry and application | Later | ⬜ Not started | — | |
| 23.2 | Admission test / interview schedule | Later | ⬜ Not started | — | |
| 23.3 | Admission fee payment | Later | ⬜ Not started | — | |
| 23.4 | Convert applicant to student + parent | Later | ⬜ Not started | — | |

## 24. Feedback and surveys

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 24.1 | Polls | P2 | ⬜ Not started | — | |
| 24.2 | Satisfaction surveys | P2 | ⬜ Not started | — | |
| 24.3 | Suggestions box | P2 | ⬜ Not started | — | |
| 24.4 | Complaint tracking | P1 | ⬜ Not started | — | |

## 25. Staff tools

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 25.1 | Staff notices (staff-only circulars) | P1 | ✅ Done | F10 | Audience "all teachers" / one teacher; teacher inbox. |
| 25.2 | Staff directory | P1 | ⬜ Not started | — | |
| 25.3 | Lesson plans / syllabus coverage | P3 | ⬜ Not started | — | |
| 25.4 | Class strength and student list | P1 | 🟡 Partial | F6, F9, F26 | Student lists in attendance/marks; class snapshot on dashboard. No standalone list screen. |
| 25.5 | Teacher-as-parent with logged edits | P0 | ✅ Done | F3 | Explicit mode switch; changes audited. |
| 25.6 | Staff leave and substitution | P2 | ⬜ Not started | — | |

## 26. Admin and management

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 26.1 | Web admin portal | P0 | ✅ Done | F1–F13 | Students, classes, subjects, contacts, attendance, announcements, leave, calendar, services, exams. |
| 26.2 | Multi-school dashboard | P3 | 🚫 Out of scope | — | Single-school locked decision. |
| 26.3 | Reports (attendance, fees, reach, adoption, PTM) | P2 | 🟡 Partial | F6, F10 | Attendance views and announcement overview; no fees/adoption/PTM reports. |
| 26.4 | Consent dashboard | P0 | ⬜ Not started | — | Primary guardian visible per student only. |
| 26.5 | Role and permission management | P0 | 🟡 Partial | F3, F4 | Fixed roles; admins/teachers can be created and deactivated. No custom permissions. |
| 26.6 | SMS / push credits and usage | P1 | ⬜ Not started | — | |
| 26.7 | Board-specific settings (State/CBSE/ICSE) | P1 | ⬜ Not started | — | |
| 26.8 | Data export for the school | P2 | ⬜ Not started | — | |
| 26.9 | Vendor support access, time-limited and logged | P0 | ⬜ Not started | — | |

## 27. Driver app

> No driver/attendant role exists. All items depend on a transport scope change (see §14).

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 27.1 | Today's trips and route in Malayalam | P2 | ⬜ Not started | — | |
| 27.2 | Start / end trip with location | P2 | ⚠️ Differs | — | Needs GPS (excluded in F15). |
| 27.3 | Student list per stop; mark boarded/dropped | P2 | ⬜ Not started | — | |
| 27.4 | Navigation to next stop | P2 | ⚠️ Differs | — | Needs GPS. |
| 27.5 | SOS button and call admin | P2 | ⬜ Not started | — | |
| 27.6 | Offline mode queue | P2 | ⬜ Not started | — | |
| 27.7 | Report delay/breakdown | P2 | ⬜ Not started | — | |
| 27.8 | Driver leave request | P2 | ⬜ Not started | — | |

## 28. Platform and quality

| # | Feature | Phase | Status | F-id | Notes |
|---|---|---|---|---|---|
| 28.1 | Mobile app (Android + iOS), small, works on 3G | P0 | 🟡 Partial | F1 | React Native app for teachers and parents (no drivers). Size/3G not verified. |
| 28.2 | Web app for admin/office/transport | P0 | ✅ Done | F1 | React admin. |
| 28.3 | Admin emergency alerts on mobile | P1 | ⬜ Not started | — | |
| 28.4 | Hosted in Indian cloud regions | P0 | ⚠️ Differs | F1 | Cloudflare Workers/D1/KV/R2 (global edge). Staging/production deploy targets were added 2026-12-21, but resource IDs are placeholders and no India data location is set. |
| 28.5 | Encryption in transit and at rest | P0 | 🟡 Partial | F1 | HTTPS via Cloudflare, plus HSTS and no-store caching on API responses (2026-12-21). At-rest relies on platform defaults, not verified. |
| 28.6 | Help centre / in-app support in Malayalam | P1 | ⬜ Not started | — | |
| 28.7 | Onboarding at PTMs via QR code | P1 | ⬜ Not started | — | |

---

## Extra: built but not in the catalogue

| Feature | F-id | Status | Notes |
|---|---|---|---|
| Password sign-in, forgot password, reset password (web + mobile) | F2 | ✅ Done | Replaces the catalogue's OTP login. |
| Splash / welcome screens | F1 | ✅ Done | Mobile only. |
| Light / dark appearance switcher | F17 | ✅ Done | Mobile only. |
| Liquid-glass mobile design system (23 screens) | (F22, dropped as F-id) | ✅ Done | Design work. |
| Teacher private calendar notes (parents never see) | F12 | ✅ Done | |
| Admin attendance override with audit trail | F6 | ✅ Done | |
| Admin leave override | F11 | ✅ Done | |
| Primary guardian freeze / reassign on consent revoke | F4 | ✅ Done | DPDP control, admin-driven. |
| Admin official exam list ("defined exams") | F20 | ✅ Done | Teachers publish marks against it; parents view per exam and compare up to 3. |
| One-off marks publish shown as a "Marks" announcement | F9 | ✅ Done | |
| Teacher marks class overview | F9 | ✅ Done | |
| Chat read state per message | F7 | ✅ Done | |
| Admin dashboard (overview) | F10 | ✅ Done | |
| Parent home class-band card | F18 | 🔄 In progress | Was an exact class rank; band only since 2026-12-21 (uncommitted). |
| Parent home "study hours" and activities cards | F18 | 🟡 Partial | Data is seeded only; no screen to enter it. |
| Smart announcement segments (fee overdue) | F25 | ✅ Done | Demo approved 2026-12-22. |
| Admin AI copilot | F24 | ⏸ On hold | Built 2026-12-22 with fixed rules; to be reworked later. Not in catalogue's AI section (which is parent/teacher-facing). |
| Announcement custom groups | F23 | ✅ Done | Demo approved 2026-12-22. Matches catalogue "custom list" (4.1). |

## Changes on 21 December 2026 (uncommitted)

Tested (API 152/152, mobile 28/28, typecheck clean) but not yet committed or demo approved.

**Security and DPDP hardening**

| Change | Catalogue items |
|---|---|
| Demo accounts with the shared password exist only in local dev; any already in a non-dev store are refused | 26.9, 28.x |
| New students are no longer auto-linked to the demo parent account outside dev | 2.x (DPDP) |
| Deactivating a teacher, admin or parent removes access and ends every session at once; admins cannot deactivate themselves | 1.10, 26.5 |
| Password reset signs the account out everywhere; an old email stops working after an email change | 2.12 |
| Minimum 8-character passwords, constant-time password checks, no account discovery by login timing | — |
| Security headers, `no-store` on API responses, `SameSite=Strict` admin cookie, JSON error responses with no internals | 28.5 |
| Exact class rank replaced by a broad band | 12.7 |
| Mobile sign-out always wipes the token and cached child data, even offline | — |
| Per-request read cache and parallel reads in the API; division list no longer stops at 1,000 | 28.1 (performance) |
| Separate `staging` / `production` deploy targets instead of shipping dev settings | 28.4 |

**Guardian flags (catalogue 1.6):** each guardian link now carries *fee payer*, *pickup allowed* and *restricted* next to the existing primary (consenting) flag.

- Admin student page has a new **Guardians** section: every linked guardian with tick boxes for the three flags, **Add guardian** (link an existing parent account) and **Remove**.
- One fee payer per student; setting it moves it from the previous holder. New students' primary guardian starts as fee payer and pickup.
- **Restricted** (custody cases): the link stays on record, but that guardian can no longer see or select the child anywhere in the app, announcements count them as skipped, and they cannot be fee payer, pickup or primary. The primary guardian cannot be restricted.
- New API: `PATCH /v1/admin/roster/student-links/:linkId`; `POST /student-links` accepts the flags and refuses a duplicate link; the student profile returns a `guardians` list. Flag changes and new links are written to the audit log.
- Older link records without the flags read as "off", so no data migration is needed.

**Staff handover on offboarding (catalogue 1.10, 7.10):** chat threads belong to a student and subject, so whoever holds the teaching assignment owns the chat. Handover moves the assignments.

- Admin → Contacts → Teachers → **Deactivate** now opens a panel listing what the teacher still holds (classes and subjects, class-teacher role, number of parent chats) and asks who takes over.
- The API refuses to deactivate a teacher who still has classes unless a replacement is given (`HANDOVER_REQUIRED`).
- The old teacher's assignments are ended yesterday (kept as history), the replacement gets them from today, and the class-teacher role moves. The replacement sees the full chat history and can reply; parents' chat list shows the new teacher.
- Refused: handing over to yourself, to an inactive teacher, or to someone who is already a class teacher.
- Inactive teachers get a **Hand over classes** action, for anyone deactivated before this change who still holds classes.
- New API: `GET` and `POST /v1/admin/roster/teachers/:teacherId/handover`; `POST …/deactivate` accepts `handover_to_teacher_id`. Handovers are audited (`roster.teacher_handover`).

**F21 — Parent announcement inbox:** paging with "Load more", keyword search (title, body, teacher), and All / General / Marks filter on the parent inbox (items 3.3, 4.8).

## Open decisions found during this check

1. **Login method:** catalogue says mobile + OTP, no passwords; app uses passwords.
2. ~~**Class rank on parent home**~~ — resolved 2026-12-21: replaced with a band (not yet committed).
3. **Transport:** catalogue expects live GPS, driver app and SOS; F15 is scoped to no GPS.
4. **Hosting region:** catalogue needs Indian cloud regions; current stack is Cloudflare global.
5. **Notifications:** no push/SMS delivery exists yet, which many P1 items depend on (absent alerts, emergency broadcasts, reminders).
6. ~~**Status docs out of sync:**~~ — resolved 2026-12-21: `ROADMAP.md` now shows F17 and F18 done, matching `project-status.yml`. F21 was re-stamped done on 2026-12-21.
7. **Retention:** chat messages are kept forever and returned in one unpaged list; audit records expire after 90 days. Neither matches a written retention policy yet (catalogue 2.13, 7.11).
8. **Deployment:** `wrangler.jsonc` now has `staging` and `production` targets (`pnpm deploy:staging`, `pnpm deploy`), but their D1/KV/R2 IDs are placeholders to fill in before the first real deploy.
