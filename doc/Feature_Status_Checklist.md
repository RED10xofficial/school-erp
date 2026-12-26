# ClassSync — Feature Status Checklist

Compares the planned **School–Parent App Feature Catalogue** (`School_Parent_App_Feature_Catalogue.md`) against what is actually built in this repo.

- **As of:** 21 December 2026 (branch `dev`; F20 and F21 finished and committed on 21 December, which completes milestone M2; F14 fees built the same day and put on hold because Razorpay is missing. Earlier text below was written against commit `b9e348d`, plus uncommitted work from 21 December: the security/DPDP hardening pass, F21 search and filters, guardian flags (1.6), and staff handover (1.10, 7.10) — see "Changes on 21 December 2026" below)
- **Sources checked:** `project-status.yml` (feature ledger), `ROADMAP.md`, `featurelist.md`, git history, and the code in `apps/api`, `apps/admin`, `apps/mobile`, `packages/i18n`.
- **F-ids** refer to the project's own feature IDs (F1–F61) in `project-status.yml`.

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
| ✅ Done | 110 |
| 🟡 Partial | 52 |
| 🔄 In progress | 12 |
| ⏸ On hold | 5 |
| 📝 Planned | 1 |
| ⬜ Not started | 54 |
| ⚠️ Differs | 4 |
| 🚫 Out of scope | 2 |
| **Total catalogue items** | **240** |

About 75% of catalogue items are fully or partly built (110 done + 52 partial + 12 in progress + 5 on hold).

Built so far is mostly the **P0/P1 communication core**: sign-in and roles, roster, attendance, subject chat, announcements, leave, calendar, marks publish, parent home and teacher home. Fees (F14) is built but on hold because Razorpay is missing (a dummy checkout stands in). Bus roster and requests (F15) is done. Fee reminders to families with overdue fees (F25) are done. The AI helper (F16) is done with demo replies only; no real AI is connected. The admin AI copilot (F24) is built with fixed rules only and is on hold, to be reworked later. The privacy notice and consent centre (F28) is done, with draft notice wording that the school must approve. Daily homework (F33) is done. The class timetable (F34) is done. Parent–teacher meetings (F35) are done. Late arrival, early pickup and low attendance (F36) are done, but alerts do not reach real phones yet. The exam timetable and report cards (F37) are done. Announcement readers, confirmation, sending later and pinning (F38) are done, but announcements send no phone alert yet. Child health and emergency details (F39) are done. Staff leave and substitute teachers (F40) are done. Moving to a new school year (F41) is done. Certificates (F42) are done. Event replies and permission slips (F43) are done, but alerts do not reach real phones yet. Live bus tracking (F44) is done, but alerts do not reach real phones yet. Emergency messages and quiet hours (F45) are done, with the same limit on phone alerts. The driver app and most P2/P3 items are not started.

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
| F27 | Bulk import from a spreadsheet | ✅ Done | Built 2026-12-22: admin **Import** page. Checks every row first, then adds students with up to two guardians, or teachers. Siblings share one parent account; running a file again skips people already added; the office downloads one-time passwords. CSV only, 200 rows per file. API 12 tests, file reader 5 tests, browser-checked in EN and ML. Demo approved 2026-12-23. |
| F28 | Privacy notice and consent centre | ✅ Done | Built 2026-12-23: notice in EN and ML before the app opens, four separate consents, withdrawal, consent log, admin **Privacy** page. Refusing or withdrawing school communication freezes the child's access until the office restores it. Notice wording is a draft and needs the school's approval. API 14 tests, mobile UI test, browser-checked in EN and ML, phone flow checked in the iOS simulator. Demo approved 2026-12-23. |
| F29 | Data retention settings | ✅ Done | Built 2026-12-23: the office sets how long chat, announcements, leave applications and activity records are kept; expired data is deleted at night. Demo approved 2026-12-23. |
| F30 | Parent data requests | ✅ Done | Built 2026-12-23: parents see the data held about their child and send correction, erasure or complaint requests, even while access is paused; the office answers them on the admin **Privacy** page. Erasing the records came with F31. Demo approved 2026-12-23. |
| F31 | Erasing a child's records | ✅ Done | Built 2026-12-23: from a parent's erasure request the office sees what is deleted and kept, then plans the erasure; it runs at night after a 7-day wait and can be stopped until then. The list of kept records needs the school's agreement. Demo approved 2026-12-23. |
| F32 | Phone notifications | ✅ Done | Built 2026-12-23 with a stand-in sender: absence, bus and data request alerts without the child's name, with a switch for each kind. Nothing reaches a real phone until an Expo project and Apple/Google push credentials exist. Demo approved 2026-12-23. |
| F33 | Daily homework | ✅ Done | Built 2026-12-23: teachers post homework with a due date for the classes and subjects they teach; parents mark it seen or done; teachers see the counts. No alerts; files can be added since F47. Demo approved 2026-12-23. |
| F34 | Class timetable | ✅ Done | Built 2026-12-23: the office sets days, periods and each class's week, with a warning when a teacher is in two classes at once; parents and teachers see the week in the app. Holidays not taken into account. Demo approved 2026-12-23. |
| F35 | Parent–teacher meetings | ✅ Done | Built 2026-12-24: the office sets the date, times and classes; parents book a time with each teacher; teachers record who came and write a note for the family. No alerts, video calls or waiting queue. Demo approved 2026-12-24. |
| F36 | Late arrival, early pickup and low attendance | ✅ Done | Built 2026-12-24: late arrivals with the time, early pickup requests approved by the office, and a warning below a percentage the office sets. Phone alerts use a stand-in sender. Demo approved 2026-12-24. |
| F37 | Exam timetable and report cards | ✅ Done | Built 2026-12-24: exam dates per class for parents and teachers; report cards from published marks and attendance, approved by the principal, with a PDF. Demo approved 2026-12-24. |
| F38 | Announcement readers, confirmation, sending later and pinning | ✅ Done | Built 2026-12-24: the office sees who opened a notice, can ask readers to confirm, set when it goes out and keep it on top until a day. Demo approved 2026-12-24. |
| F39 | Child health and emergency details | ✅ Done | Built 2026-12-24: emergency contacts, allergies and medical alerts, medicine at school and sick-room visits. Demo approved 2026-12-24. |
| F40 | Staff leave and substitute teachers | ✅ Done | Built 2026-12-24: teachers apply for leave, the office answers and picks a free teacher for each lesson. Demo approved 2026-12-25. |
| F41 | Moving to a new school year | ✅ Done | Built 2026-12-25: the office moves all children to the next class, with a preview and undo; old records stay readable. Demo approved 2026-12-25. |
| F42 | Certificates and document requests | ✅ Done | Built 2026-12-25: parents ask in the app; the office corrects, numbers, prints and keeps a register. Demo approved 2026-12-25. |
| F43 | Event replies and permission slips | ✅ Done | Built 2026-12-25: the office asks families about an event, parents answer in the app, and the list can be printed. Demo approved 2026-12-25. |
| F44 | Live bus tracking | ✅ Done | Built 2026-12-25: driver page, live map for parents and office, and alerts when the bus is near, late, broken down or on another route. Demo approved 2026-12-25. |
| F45 | Emergency broadcast and quiet hours | ✅ Done | Built 2026-12-25: urgent messages with a banner to confirm, a list of who has not, quiet hours, chat alerts and teacher office hours. Demo approved 2026-12-25. |
| F46 | Chat safety and complaints | ✅ Done | Built 2026-12-25: reporting a chat message, concerns with status and reply-by date, serious ones only to the principal, and opening a chat only with a written reason that the family sees. Demo approved 2026-12-25. |
| F47 | Photos and files in messages | ✅ Done | Built 2026-12-25: PDFs and photos in announcements, homework and chat; opened only by people who can read the message, deleted with it, and place details removed from photos. Demo approved 2026-12-25. |
| F48 | One inbox and a fuller Today card | ✅ Done | Built 2026-12-25: the parent home shows bus, homework, events, meetings and fees; one inbox holds all school alerts and notices with search and filters. Demo approved 2026-12-25. |
| F49 | Half-day leave and private medical certificates | ✅ Done | Built 2026-12-25: leave for a morning or afternoon that attendance follows; certificates only guardians, class teacher and office can open, deleted after 30 days. Demo approved 2026-12-25. |
| F50 | Help in Malayalam and joining by QR code | ✅ Done | Built 2026-12-25: the office prints QR slips, guardians open their account with one; short help answers on the phone in both languages. Demo approved 2026-12-25. |
| F51 | Bus safety | ✅ Done | Built 2026-12-25: boarding list for the driver, alerts to parents when a child gets on, off or does not get on, and an SOS button to the office. Demo approved 2026-12-25. |
| F52 | Homework follow-up | ✅ Done | Built 2026-12-25: teachers mark who has not done homework, guardians are told and can write a note, class teachers see who often misses it. Demo approved 2026-12-25. |
| F53 | Approved pickup people | ✅ Done | Built 2026-12-25: guardians list who may collect the child, with photo and phone; the office checks the photo and records who came; guardians are told. Demo approved 2026-12-25. |
| F54 | Marks from Excel and grades beyond exams | ✅ Done | Built 2026-12-25: teachers fill in a class list in Excel, and every row is checked before saving; class teachers grade art, sports, behaviour and so on for the report card. Demo approved 2026-12-25. |
| F55 | Class diary and what to bring | ✅ Done | Built 2026-12-25: teachers write what the class did and what to bring; parents read it by day and get an alert the evening before. Demo approved 2026-12-25. |
| F56 | Fee receipts, reductions and refunds | ✅ Done | Built 2026-12-25: numbered PDF receipts, reductions with a reason, refunds and corrections that stay visible, and a daily collection report in Excel. Demo approved 2026-12-26. |
| F57 | Documents for each child and the school handbook | ✅ Done | Built 2026-12-26: the office asks for documents, parents send them, the office accepts or sends back; files are deleted by themselves. Demo approved 2026-12-26. |
| F58 | Kerala holidays and reminders | ✅ Done | Built 2026-12-26: the office adds Kerala holidays from a list; parents get reminders and can add events to the phone calendar. Demo approved 2026-12-26. |
| F59 | Hand in homework and study material | ✅ Done | Built 2026-12-26: parents send photos or a PDF of finished work, the teacher comments; teachers share notes and worksheets with a class. Demo approved 2026-12-26. |
| F60 | Buses, drivers and offers of a bus stop | ✅ Done | Built 2026-12-26: reminders for bus papers, relief drivers, driver leave, driver page without internet, map of requests, families accept a stop and fee, Vidya Vahan steps. Demo approved 2026-12-26. |
| F61 | AI help and AI connection | 🔄 In progress | Built 2026-12-26: the office connects the school's own AI service; drafts for teachers, hard topics, hiding or correcting what a parent is told, follow-ups for parents. No real AI service tried; phone screens not yet checked. Waiting for demo approval. |
| F22 | Mobile liquid-glass redesign | 🚫 Dropped | Done as design work, not a feature |


---

## Extra: built but not in the catalogue

| Feature | F-id | Status | Notes |
|---|---|---|---|
| Password sign-in, forgot password, reset password (web + mobile) | F2 | ✅ Done | Replaces the catalogue's OTP login. |
| Splash / welcome screens | F1 | ✅ Done | Mobile only. |
| Light / dark appearance switcher | F17 | ✅ Done | Mobile only. |
| Liquid-glass mobile design system (23 screens) | F22 | ✅ Done | Design work; F22 is dropped as a feature ID. |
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
3. **Transport:** live tracking is built from the driver’s phone (F44); the catalogue also expects SOS, boarding marks and AIS-140 devices.
4. **Hosting region:** catalogue needs Indian cloud regions; current stack is Cloudflare global.
5. **Notifications:** no push/SMS delivery exists yet, which many P1 items depend on (absent alerts, emergency broadcasts, reminders).
6. ~~**Status docs out of sync:**~~ — resolved 2026-12-21: `ROADMAP.md` now shows F17 and F18 done, matching `project-status.yml`. F21 was re-stamped done on 2026-12-21.
7. **Retention:** the office can now set periods (F29), but the school still has to decide them. Until then chat messages, announcements and leave applications are kept, and audit records expire after 90 days. Chat messages are still returned in one unpaged list.
8. **Deployment:** `wrangler.jsonc` now has `staging` and `production` targets (`pnpm deploy:staging`, `pnpm deploy`), but their D1/KV/R2 IDs are placeholders to fill in before the first real deploy.

---

## Full feature list (all modules)

Every catalogue item in one list. The **#** column keeps the catalogue number (module.item) so it can be matched to the catalogue.

**Notes from the modules:**

- *Home screen and notifications:* **Note:** No push-notification delivery exists yet. Attendance changes only queue a "re-notify" marker; nothing sends it to a phone.
- *School transport:* The project decision for F15 was **bus roster and requests with no live GPS**. The user changed this on 2026-12-25: F44 adds live tracking from the driver’s phone.
- *Driver app:* No driver/attendant role exists. All items depend on a transport scope change (see §14).

| # | F-id | Feature | Ledger status | Notes |
|---|---|---|---|---|
| 1.1 | F2 | Login with mobile number + OTP (no passwords) | ⚠️ Differs | Built as password login + forgot/reset password. Since 2026-12-22 the office can also reset a parent's or teacher's password from the admin app. No OTP. |
| 1.2 | F3 | One person, many roles (Staff/Parent switch) | ✅ Done | Mode-select screen (Teacher mode / Parent mode). |
| 1.3 | F5 | Multiple children per parent, child switcher | ✅ Done | Child picker sheet + carousel on home. |
| 1.4 | — | Children in different schools, one parent account | 🚫 Out of scope | Single-school only (locked decision). |
| 1.5 | F4 | Multiple guardians per child | ✅ Done | Many linked contacts per student. |
| 1.6 | F4 | Guardian flags: consenting, fee payer, pickup, restricted | 🔄 In progress | All four flags built and tested 2026-12-21 (admin student page → Guardians). Restricted guardians lose all app access to the child. Awaiting demo approval and commit. |
| 1.7 | — | Gulf/NRI support (time zones, international numbers) | ⬜ Not started |  |
| 1.8 | F4 | Class/subject teacher assignments per year and section | ✅ Done | Class teachers + teaching assignments (with end dates). |
| 1.9 | F41 | Academic year rollover | ✅ Done | Built 2026-12-25: move up, keep back or leave, new teachers, preview and undo. The timetable is not changed. Demo approved 2026-12-25. |
| 1.10 | F4, F7 | Staff onboarding/offboarding (revoke access, hand over threads) | 🔄 In progress | Deactivation removes access and ends all sessions; since 2026-12-21 a teacher with classes must be handed over to a replacement first (classes, class-teacher role and parent chats move). Built and tested; awaiting demo approval and commit. |
| 1.11 | F27 | Bulk import from Excel / existing ERP | 🟡 Partial | Built 2026-12-22: students with guardians, and teachers, from a CSV saved out of Excel. No direct .xlsx or ERP connection; no other staff types. Demo approved 2026-12-23. |
| 1.12 | F1 | Language choice: English / Malayalam | ✅ Done | `packages/i18n` en + ml, mobile and admin. |
| 1.13 | F1 | Accessibility: large text, screen-reader labels, voice notes | 🟡 Partial | WCAG AA design tokens and touch targets; no voice notes, no dedicated large-text mode. |
| 2.1 | F28 | Privacy notice (EN + ML) before data collection | ✅ Done | Shown to the primary guardian before the app opens, per child and notice version. Draft wording; needs the school's approval. |
| 2.2 | F4 | Verifiable parental consent (admission records / DigiLocker) | 🟡 Partial | Admin names a primary guardian; no verification flow or DigiLocker. |
| 2.3 | F28, F16 | Separate consent toggles (core, photos, AI, marketing) | ✅ Done | All four built. Photos and marketing choices are recorded only: no feature uses them yet. |
| 2.4 | F28, F4 | Withdraw consent as easily as giving it | ✅ Done | Same button in Settings → Privacy and consent. Withdrawing core asks once, then freezes the child; only the office can restore it. |
| 2.5 | F28 | Consent log per guardian (notice version, timestamp) | ✅ Done | Kept per child with guardian, notice version, language and time; does not expire after 90 days. |
| 2.6 | F30 | "My data" view | ✅ Done | Child and own details, plus each kind of record and how long it is kept. Demo approved 2026-12-23. |
| 2.7 | F30 | Correction requests | ✅ Done | Sent from the app; the office corrects the record and replies. Demo approved 2026-12-23. |
| 2.8 | F30, F31 | Erasure request when child leaves | ✅ Done | Primary guardian asks; the office erases the records after a 7-day wait, keeping the register, attendance, marks and fees. Demo approved 2026-12-23. |
| 2.9 | — | Nominee for parent's data | ⬜ Not started |  |
| 2.10 | F30 | Grievance / data request tracker | ✅ Done | Office list with due dates, status and replies; phone alert on a reply built with F32 (stand-in sender). Demo approved 2026-12-23. |
| 2.11 | — | Per-event photo consent | ⬜ Not started |  |
| 2.12 | F4, F6, F7, F9 | Audit log of who viewed/changed which record | 🟡 Partial | Audit records for roster, attendance, marks and chat changes; since 2026-12-21 also account deactivations and password resets. No admin screen to view them; record *views* not logged, except opening a concern, a report or a chat (F46); records expire after 90 days. |
| 2.13 | F29 | Retention settings per data type | ✅ Done | Chat, announcements, leave applications (with early pickup requests), activity log, and concerns with reports and opened chats (F46); set on the admin Privacy page, deleted at night. Student records, attendance, marks and fees are not covered. |
| 2.14 | — | Breach response runbook | ⬜ Not started |  |
| 3.1 | F18, F48 | Parent "Today" card per child | ✅ Done | Built 2026-12-25: attendance, marks, bus, homework, events, meetings and fees due. Demo approved 2026-12-25. |
| 3.2 | F26 | Teacher home (timetable, pending marks, leave, messages) | 🟡 Partial | Class snapshot: attendance, performance, students needing attention, schedule, announcements, quick actions. The schedule shows the teacher's real classes since F34 (2026-12-23). |
| 3.3 | F21, F48 | Unified notification inbox with filters | ✅ Done | Built 2026-12-25: notices and all school alerts in one list, with search and eight filters. For parents only. Demo approved 2026-12-25. |
| 3.4 | F45 | Priority levels (emergency with sound/SMS) | 🟡 Partial | Built 2026-12-25: emergencies ignore quiet hours and switched-off alerts. No SMS and no special sound. Demo approved 2026-12-25. |
| 3.5 | F45 | Quiet hours | ✅ Done | Built 2026-12-25: set by the school; several waiting alerts become one. Demo approved 2026-12-25. |
| 3.6 | F32 | Notification preferences per category | ✅ Done | Parents turn absence, bus and data request alerts on or off in Settings. Demo approved 2026-12-23. |
| 3.7 | — | SMS fallback | ⬜ Not started |  |
| 3.8 | — | WhatsApp channel (opt-in) | ⬜ Not started |  |
| 4.1 | F8, F10, F23, F25 | Broadcast to school, grade, section, bus route, club, custom list | 🟡 Partial | School, class, division, one student, all teachers, one teacher, students with overdue fees, custom student list (F23). A bus route or club can be saved as a custom list by hand; neither is a built-in audience. |
| 4.2 | F47 | Attachments (PDF, images, video links) | 🟡 Partial | Built 2026-12-25: PDFs and photos; no video links. Demo approved 2026-12-25. |
| 4.3 | F38 | Read receipts + "who hasn't read" | ✅ Done | Built 2026-12-24 for office announcements, counted by child or teacher. Records end after 180 days. Demo approved 2026-12-24. |
| 4.4 | F38 | Acknowledge button | ✅ Done | Built 2026-12-24: the office can ask readers to confirm they have read a notice. Demo approved 2026-12-24. |
| 4.5 | F38 | Scheduled sending | ✅ Done | Built 2026-12-24: can be changed or cancelled until it goes out. No phone alert. Demo approved 2026-12-24. |
| 4.6 | — | AI auto-translate to Malayalam | ⬜ Not started |  |
| 4.7 | F45 | Emergency broadcast | ✅ Done | Built 2026-12-25: school, classes or one bus route; phone alerts need the push service. Demo approved 2026-12-25. |
| 4.8 | F21 | Circular archive, searchable | ✅ Done | Keyword search (title, body, teacher), All/General/Marks filter and paging; teacher and school notices together. |
| 4.9 | F38 | Pinned notices | ✅ Done | Built 2026-12-24: on top until the end of a chosen day. Demo approved 2026-12-24. |
| 5.1 | F12 | Academic calendar | ✅ Done | Admin publishes; parents and teachers view. |
| 5.2 | F58 | Kerala holidays preloaded | ✅ Done | Built 2026-12-26: 28 government holidays for 2027; the office confirms the dates. Demo approved 2026-12-26. |
| 5.3 | F12 | Class-level calendar (tests, deadlines, trips) | 🟡 Partial | Teachers have private calendar notes only; not shared with parents. |
| 5.4 | F58 | Sync to phone calendar | 🟡 Partial | Built 2026-12-26: one event at a time; a later change is not carried over. Demo approved 2026-12-26. |
| 5.5 | F58 | Event reminders | ✅ Done | Built 2026-12-26: on the school day before events, booked meetings and last days. Demo approved 2026-12-26. |
| 5.6 | F12 | Event pages (dress code, what to bring, venue) | 🟡 Partial | Event title, time and details; no structured dress code / bring list. |
| 5.7 | F43 | RSVP | ✅ Done | Built 2026-12-25. Demo approved 2026-12-25. |
| 5.8 | F43 | Permission slips with consent and payment | 🟡 Partial | Built 2026-12-25: permission only, no payment in the slip. Demo approved 2026-12-25. |
| 5.9 | — | Volunteer sign-up | ⬜ Not started |  |
| 5.10 | F43 | Change/cancellation alerts | 🟡 Partial | Built 2026-12-25: shown in the app; phone alerts need the push service. Demo approved 2026-12-25. |
| 6.1 | F34 | Class timetable | ✅ Done | Built 2026-12-23: office page and parent screen; the home shortcut opens it. Holidays not taken into account. Demo approved 2026-12-23. |
| 6.2 | F34 | Teacher's personal timetable | ✅ Done | Built 2026-12-23: own week in the app and today's classes on the home screen. Demo approved 2026-12-23. |
| 6.3 | F40 | Substitution alerts | ✅ Done | Built 2026-12-24: the substitute and the families see the change in the app. No phone alert. Demo approved 2026-12-25. |
| 6.4 | F37 | Exam timetable and seating plan | 🟡 Partial | Built 2026-12-24: the office sets the dates and times; parents and teachers see them in the app. No seating plan. Demo approved 2026-12-24. |
| 6.5 | — | Special schedule days | ⬜ Not started |  |
| 6.6 | F55 | "What to bring tomorrow" | ✅ Done | Built 2026-12-25: on the home page and in the class diary, with an evening alert. Demo approved 2026-12-25. |
| 7.1 | F7 | One-to-one chat per child | ✅ Done | One thread per child per subject. |
| 7.2 | F7 | No phone numbers shown; masked calling | 🟡 Partial | Numbers not shown; no masked calling. |
| 7.3 | F45 | Teacher office hours | ✅ Done | Built 2026-12-25: for chat alerts; the parent sees from when the teacher may read it. Demo approved 2026-12-25. |
| 7.4 | F8 | Class group, announcement-only | 🟡 Partial | Class announcements (one-way) cover this; no group thread. |
| 7.5 | F47 | Voice notes, images, documents | 🟡 Partial | Built 2026-12-25: photos and PDFs; no voice notes. Demo approved 2026-12-25. |
| 7.6 | — | Quick reply templates | ⬜ Not started |  |
| 7.7 | F61 | AI message drafts | 🔄 In progress | Built 2026-12-26: Teacher drafts from fixed purposes in chat. Waiting for demo approval. |
| 7.8 | F46 | Escalate to principal | ✅ Done | Built 2026-12-25: an answered concern can go to the principal once; serious ones go there directly. Demo approved 2026-12-25. |
| 7.9 | F46 | Report / block abuse | 🟡 Partial | Built 2026-12-25: reporting a message; no blocking of a person. Demo approved 2026-12-25. |
| 7.10 | F7 | Threads move to new teacher | 🔄 In progress | Comes with the 1.10 handover: the replacement reads full history and replies; parents see the new teacher. Awaiting demo approval and commit. |
| 7.11 | F29 | Chat retention limits and export | 🟡 Partial | Retention limit built (F29); no export. |
| 7.12 | F45 | Do-not-disturb on Sundays/holidays | ✅ Done | Built 2026-12-25: part of quiet hours, for all alerts that can wait. Demo approved 2026-12-25. |
| 8.1 | F35 | PTM schedule per class | ✅ Done | Built 2026-12-24: office page with date, times and classes; teachers come from the class assignments. Demo approved 2026-12-24. |
| 8.2 | F35 | Parents book slots | ✅ Done | Built 2026-12-24: book, change or cancel in the app; taken times are hidden. No reminders. Demo approved 2026-12-24. |
| 8.3 | — | Video call option | ⬜ Not started |  |
| 8.4 | — | Waiting-queue view | ⬜ Not started |  |
| 8.5 | F35 | Meeting notes and action points | ✅ Done | Built 2026-12-24: the teacher writes both; the family reads them in the app. The office does not see them. Demo approved 2026-12-24. |
| 8.6 | F35 | Parent attendance at PTM | ✅ Done | Built 2026-12-24: the teacher records it; the office sees it for each booking. Demo approved 2026-12-24. |
| 9.1 | F6 | Daily attendance by class teacher | ✅ Done | Tap list; corrections logged. |
| 9.2 | — | Period-wise attendance | ⬜ Not started |  |
| 9.3 | F6 | Automatic "absent today" alert | 🟡 Partial | Alert built with F32 (once per absence, plus corrections), but only a stand-in sender: nothing reaches a real phone until push credentials exist. No SMS. |
| 9.4 | F36 | Late-arrival marking and alert | 🟡 Partial | Built 2026-12-24: the class teacher or office marks late with the time; parents see it in the app. The alert has only a stand-in sender, so nothing reaches a real phone yet. Demo approved 2026-12-24. |
| 9.5 | F19 | Monthly percentage and calendar view | ✅ Done | Present / leave / absent / not marked. |
| 9.6 | F36 | Low-attendance warning | ✅ Done | Built 2026-12-24: the office sets the percentage; children below it are shown to the office, the class teacher and their parents. No phone alert. Demo approved 2026-12-24. |
| 9.7 | F36 | Early pickup / gate pass | ✅ Done | Built 2026-12-24: guardians allowed to collect ask in the app; the office approves and records when the child leaves; the class teacher sees it. No printed pass or code. Demo approved 2026-12-24. |
| 9.8 | — | Staff attendance | ⬜ Not started |  |
| 10.1 | F11, F49 | Parent applies (dates, half/full day, reason, medical cert) | ✅ Done | Built 2026-12-25: full days, a morning or an afternoon, with reason and certificates. Demo approved 2026-12-25. |
| 10.2 | F11 | Class teacher approves/rejects/asks for details | ✅ Done | Approve/reject; no "ask for details" state. |
| 10.3 | F11 | Long leave routed to principal | 🟡 Partial | Admin can override any leave; no threshold-based routing. |
| 10.4 | F11, F19 | Approved leave marks attendance as "leave" | ✅ Done | Shown as leave in the attendance calendar. |
| 10.5 | F51 | Bus attendant list updated | ✅ Done | Built 2026-12-25: children on leave, absent or collected are shown as not expected. Demo approved 2026-12-25. |
| 10.6 | — | Subject teachers notified | ⬜ Not started |  |
| 10.7 | F11 | Leave history | ✅ Done | Parent leave list. |
| 10.8 | F40 | Staff leave with balances | ✅ Done | Built 2026-12-24: teachers apply and see days taken; the office answers and sets the days allowed. No half days. Demo approved 2026-12-25. |
| 10.9 | F40 | Substitute teacher with temporary access | ✅ Done | Built 2026-12-24: the substitute can open the class only on the day itself. Demo approved 2026-12-25. |
| 10.10 | F60 | Relief driver assignment | ✅ Done | Built 2026-12-26: own link that works only on the chosen days; families are told. Demo approved 2026-12-26. |
| 10.11 | F49 | Medical certificate privacy + auto-delete | ✅ Done | Built 2026-12-25: opened only by guardians, class teacher and office; deleted 30 days after the leave. Demo approved 2026-12-25. |
| 11.1 | F33 | Daily homework per subject | ✅ Done | Built 2026-12-23: title, details and due date per class and subject. Files can be added since F47. Demo approved 2026-12-23. |
| 11.2 | F55 | Digital diary (classwork summary) | ✅ Done | Built 2026-12-25: by subject and day, with the homework given. Demo approved 2026-12-25. |
| 11.3 | F33 | Parent marks homework seen/done | ✅ Done | Built 2026-12-23; teachers see counts, and names since F52. Demo approved 2026-12-23. |
| 11.4 | F59 | Student submissions | ✅ Done | Built 2026-12-26: when the teacher asks for it; deleted 30 days after the due date. Demo approved 2026-12-26. |
| 11.5 | F59 | Teacher comments on submissions | ✅ Done | Built 2026-12-26: one comment for each child, read by all guardians. Demo approved 2026-12-26. |
| 11.6 | F52 | Missed-homework alerts | ✅ Done | Built 2026-12-25: one alert when the teacher marks it; phone alerts need the push service. Demo approved 2026-12-25. |
| 11.7 | — | Holiday homework / project packs | ⬜ Not started |  |
| 11.8 | F59 | Study material library | ✅ Done | Built 2026-12-26: for each class and subject. Demo approved 2026-12-26. |
| 12.1 | F9 | Marks per test/assignment/exam per subject | ✅ Done |  |
| 12.2 | F9 | Mobile marks entry grid | ✅ Done | Roster grid per assignment. |
| 12.3 | F54 | Bulk marks upload from Excel | ✅ Done | Built 2026-12-25: by the subject teacher in the app, .xlsx only. Demo approved 2026-12-25. |
| 12.4 | F9 | Marks release control | 🟡 Partial | Teacher draft → publish. No admin/class-teacher approval step. |
| 12.5 | F20 | Subject trend graph | 🟡 Partial | Side-by-side table comparing up to 3 exams per subject (F20, done). No graph yet. |
| 12.6 | — | Topic/competency view | ⬜ Not started |  |
| 12.7 | F18 | Class comparison in bands only (no ranks) | 🔄 In progress | Exact rank replaced by a broad band (Top 20% / Top 40%) on 2026-12-21; tested, not yet committed. |
| 12.8 | F9 | Teacher remarks per subject | 🟡 Partial | Reports published with marks; no structured per-subject remark. |
| 12.9 | F37 | Report cards (PDF, principal-approved) | ✅ Done | Built 2026-12-24: prepared by the office from published marks and attendance, approved by the principal, then shown to parents with a PDF. Simple layout. Demo approved 2026-12-24. |
| 12.10 | F54 | Co-scholastic grades | ✅ Done | Built 2026-12-25: areas and scale set by the office, grades by the class teacher, on the report card. Demo approved 2026-12-25. |
| 12.11 | F20, F37 | Exam timetable, syllabus, hall tickets | 🟡 Partial | Admin exam catalog (names and order) done. Exam timetable built 2026-12-24 (F37), demo approved 2026-12-24. No syllabus or hall tickets. |
| 12.12 | — | Re-evaluation request | ⬜ Not started |  |
| 12.13 | — | Board exam registration info | ⬜ Not started |  |
| 13.1 | F16 | Monthly progress summary per child | 🟡 Partial | On demand (parent asks), not monthly. Demo replies only. |
| 13.2 | F16 | Subjects/topics needing care, with evidence | 🟡 Partial | Demo replies name subjects that need practice; topic-level detail not built. |
| 13.3 | F61 | Home-practice suggestions | 🔄 In progress | Built 2026-12-26: Teacher-shared study material for subjects needing practice. Waiting for demo approval. |
| 13.4 | F61 | "Talk to the teacher" prompt | 🔄 In progress | Built 2026-12-26: Button to open the subject chat. Waiting for demo approval. |
| 13.5 | F61 | Class insight: hardest topics | 🔄 In progress | Built 2026-12-26: Teacher records counts by topic. Waiting for demo approval. |
| 13.6 | F26 | Students who may need support | 🟡 Partial | Teacher dashboard "students needing attention" (rule-based, not AI). |
| 13.7 | F61 | Question paper / worksheet drafts | 🔄 In progress | Built 2026-12-26: Draft question papers. Waiting for demo approval. |
| 13.8 | F61 | Report card remark drafts | 🔄 In progress | Built 2026-12-26: Remark suggestion on the marks roster. Waiting for demo approval. |
| 13.9 | F61 | Lesson plan help | 🔄 In progress | Built 2026-12-26: Draft lesson plans. Waiting for demo approval. |
| 13.10 | F61 | Teacher can hide/correct insights | 🔄 In progress | Built 2026-12-26: Hide a subject or add a note. Waiting for demo approval. |
| 13.11 | F16 | School AI switch; parent opt-out per child | ✅ Done | School switch and per-child consent by the primary guardian. |
| 13.12 | F16, F24 | Safeguards (pseudonymised, no training, no labels) | 🟡 Partial | Names and contacts removed, bands instead of marks, request stopped if a name is left (F16). |
| 14.1 | F44 | Driver app: start/end trip, share location | 🟡 Partial | Built 2026-12-25: a web page behind a private link, not an app; it must stay open. Demo approved 2026-12-25. |
| 14.2 | — | Use bus's AIS-140 GPS device | ⚠️ Differs | F44 uses the driver’s phone instead. |
| 14.3 | F44 | Live bus location for parents | ✅ Done | Built 2026-12-25: OpenStreetMap, own child’s bus only, during trips only. Demo approved 2026-12-25. |
| 14.4 | F44 | ETA / "bus 2 stops away" alert | 🟡 Partial | Built 2026-12-25: 3 or 2 stops before, as the parent chooses; phone alerts need the push service. Demo approved 2026-12-25. |
| 14.5 | F51 | Boarding/drop confirmation by attendant | ✅ Done | Built 2026-12-25: on the driver’s page, which an attendant can use too. Demo approved 2026-12-25. |
| 14.6 | F51 | "Child not boarded" alert | ✅ Done | Built 2026-12-25: to parents and the office; children on leave are left out. Demo approved 2026-12-25. |
| 14.7 | F15 | Delay / breakdown / replacement bus alert | 🟡 Partial | Office sets a route status (delayed / not running) with a note; parents see it on the Bus tab. Phone alert built with F32, with a stand-in sender only. F44 adds late, broken down and route changed from the driver. No replacement bus. |
| 14.8 | F44 | Admin live map; overspeed/deviation/SOS | 🟡 Partial | Built 2026-12-25: live map; SOS added with F51; no overspeed or deviation. Demo approved 2026-12-25. |
| 14.9 | F51 | Driver SOS button | ✅ Done | Built 2026-12-25: one tap, on every office page with the place of the bus. Demo approved 2026-12-25. |
| 14.10 | F15 | Route, stop and pickup-time management | ✅ Done | Admin Bus page: routes, ordered stops, pickup and drop times, turn routes off. |
| 14.11 | F15 | Bus details for parents | 🟡 Partial | Route, stop, times and status on the parent Bus tab; F60 adds the bus number and a relief driver's first name. No masked call. |
| 14.12 | F60 | Document expiry reminders | ✅ Done | Built 2026-12-26: five papers for each bus and the driver's licence, from 30 days before. Demo approved 2026-12-26. |
| 14.13 | F60 | Vidya Vahan registration help | ✅ Done | Built 2026-12-26: steps for each bus and the phone numbers to enter; no connection to the department. Demo approved 2026-12-26. |
| 14.14 | F44 | Short location history, then deleted | ✅ Done | Built 2026-12-25: only the latest place is kept, deleted at the end of the trip. Demo approved 2026-12-25. |
| 14.15 | F51 | Trip-wise attendance on bus | ✅ Done | Built 2026-12-25: per bus and day in the office, kept for 30 days. Demo approved 2026-12-25. |
| 14.16 | F15 | Opt in/out of transport, with fee change | 🟡 Partial | Join and leave requests built; F60 shows the fee before a family accepts. The amount to pay is still entered by hand (F14 on hold). |
| 15.1 | F15, F60 | Request a new stop/route (map pin) | ✅ Done | Place in words, and by choice a rough place set by hand on a map; the phone's location is never asked for. Demo approved 2026-12-26. |
| 15.2 | F15 | Change-of-stop request | ✅ Done | Change stop or route; two guardians asking the same share one request. |
| 15.3 | F60 | Demand map clustering requests | ✅ Done | Built 2026-12-26: requests near each other are counted together; names only after a click. Demo approved 2026-12-26. |
| 15.4 | F15 | Approve / reject / waitlist with reasons | 🟡 Partial | Approve or reject with a note the family sees; no waitlist. |
| 15.5 | F60 | Parent sees new stop/time/fee and accepts | ✅ Done | Built 2026-12-26: nothing changes until a guardian accepts; the fee is entered under Fees by hand. Demo approved 2026-12-26. |
| 15.6 | F44 | Route-change notices to affected parents | 🟡 Partial | Built 2026-12-25: also when the office changes a stop’s time or place. Demo approved 2026-12-25. |
| 16.1 | F14 | Fee structure with heads | 📝 Planned |  |
| 16.2 | — | Transport fee by distance slab | ⬜ Not started |  |
| 16.3 | F56 | Concessions | ✅ Done | Built 2026-12-25: the office lowers one fee of one child, with a reason. Demo approved 2026-12-26. |
| 16.4 | F14 | Pay by UPI/card/net banking via gateway | ⏸ On hold | Razorpay missing; parents get a labelled test checkout until it is connected. |
| 16.5 | — | Multi-child checkout | ⬜ Not started |  |
| 16.6 | F14 | Partial payments / instalments | ⏸ On hold | Partial cash payments built; no instalment plans. |
| 16.7 | F56 | Instant PDF receipts | ✅ Done | Built 2026-12-25: numbered, in English or Malayalam, for office and parents. Demo approved 2026-12-26. |
| 16.8 | F14, F25 | Due-date reminders and late fees | ⏸ On hold | Late fee added on its own after the due date (F14); the office can send reminders to overdue families (F25, built 2026-12-22). No automatic or before-due-date reminders. |
| 16.9 | F14 | Fee history and outstanding balance | ⏸ On hold | Built (parent Fees tab, admin Fees page, student profile). |
| 16.10 | F14 | Offline payments recorded | ⏸ On hold | Built: cash, and since F56 also UPI, cheque and bank transfer. |
| 16.11 | F56 | Refunds and adjustments | ✅ Done | Built 2026-12-25: refunds and corrections with a reason; the first entry stays visible. Demo approved 2026-12-26. |
| 16.12 | F25 | Defaulter reports (office only) | 🟡 Partial | Overdue students can be counted and reminded by class, division and days overdue; no defaulter report or export. |
| 16.13 | F56 | Tally export, daily collection report | 🟡 Partial | Built 2026-12-25: daily collection page and Excel file; no Tally file of its own. Demo approved 2026-12-26. |
| 16.14 | F42 | Fee certificates for income tax | ✅ Done | Built 2026-12-25: payments of one financial year. Demo approved 2026-12-25. |
| 16.15 | — | Other payments (exam, trip, books, uniform) | ⬜ Not started |  |
| 17.1 | F13 | School/approved providers list activities | 🟡 Partial | School-run optional services only; no outside providers. |
| 17.2 | F13 | Activities tab, browse by type/age | 🟡 Partial | Parent services list; no type/age filters. |
| 17.3 | F13 | Listing details (provider, fee, schedule, safety) | 🟡 Partial | Capacity and audience; no provider/safety credentials. |
| 17.4 | F13 | Enrol and pay in app, split settlement | 🟡 Partial | Opt-in + waitlist built; payment is offline only. |
| 17.5 | — | Promotional notification opt-in | ⬜ Not started |  |
| 17.6 | — | Provider attendance/progress updates | ⬜ Not started |  |
| 17.7 | — | Provider verification records | ⬜ Not started |  |
| 17.8 | — | Reviews from enrolled parents | ⬜ Not started |  |
| 18.1 | — | Clubs and houses | ⬜ Not started |  |
| 18.2 | — | Sports teams and results | ⬜ Not started |  |
| 18.3 | — | Kalolsavam / Sasthrolsavam / sports meet | ⬜ Not started |  |
| 18.4 | F18 | Achievements in child profile | 🟡 Partial | Parent home shows an "activities" card, but data is seeded only — no entry screen. |
| 18.5 | — | Digital certificates | ⬜ Not started |  |
| 19.1 | — | Event gallery | ⬜ Not started |  |
| 19.2 | — | Consent-based photo filtering | ⬜ Not started |  |
| 19.3 | — | Downloads disabled, watermarked | ⬜ Not started |  |
| 19.4 | — | Auto-delete galleries | ⬜ Not started |  |
| 20.1 | F39 | Emergency contacts per child | ✅ Done | Built 2026-12-24: guardians list who to call, in order; office and class teacher can call them. Demo approved 2026-12-24. |
| 20.2 | F39 | Allergy / critical medical alert | ✅ Done | Built 2026-12-24: guardians enter it; the class teacher sees an alert on attendance. Demo approved 2026-12-24. |
| 20.3 | F39 | Medicine-at-school authorisation | ✅ Done | Built 2026-12-24: a guardian allows a medicine for set days; the office records each dose. Demo approved 2026-12-24. |
| 20.4 | F39 | Sick-room visit note | ✅ Done | Built 2026-12-24: the office records the visit; guardians get a notice. Phone alert uses the stand-in sender. Demo approved 2026-12-24. |
| 20.5 | F53 | Authorised pickup persons with photo | ✅ Done | Built 2026-12-25: up to 5 people per child, and an office-only note of people who must not collect. Demo approved 2026-12-25. |
| 20.6 | — | Visitor log | ⬜ Not started |  |
| 20.7 | F45 | Emergency drill / incident notifications | 🟡 Partial | Built 2026-12-25: safety incidents through the emergency message; no drills. Demo approved 2026-12-25. |
| 20.8 | F46 | Anti-bullying / safety concern reporting | ✅ Done | Built 2026-12-25: part of concerns, sent to the office or only to the principal. Demo approved 2026-12-25. |
| 21.1 | — | Weekly canteen menu | ⬜ Not started |  |
| 21.2 | — | Canteen prepaid wallet | ⬜ Not started |  |
| 21.3 | — | Book and uniform orders | ⬜ Not started |  |
| 21.4 | — | Library | ⬜ Not started |  |
| 21.5 | — | Lost and found | ⬜ Not started |  |
| 22.1 | F42 | Request bonafide / TC / conduct / fee certificate | ✅ Done | Built 2026-12-25; also for children who have left. Demo approved 2026-12-25. |
| 22.2 | F42 | Track request, download signed PDF | 🟡 Partial | Built 2026-12-25: status and PDF in the app. The PDF is not signed; the signed copy is on paper. Demo approved 2026-12-25. |
| 22.3 | F57 | Document vault per child | ✅ Done | Built 2026-12-26: one page per child for guardians and office. Demo approved 2026-12-26. |
| 22.4 | F57 | School handbook, rules, policies | ✅ Done | Built 2026-12-26: up to 30 papers for every parent. Demo approved 2026-12-26. |
| 22.5 | F57 | Upload documents requested by school | ✅ Done | Built 2026-12-26: photo or PDF, checked by the office. Demo approved 2026-12-26. |
| 23.1 | — | Online enquiry and application | ⬜ Not started |  |
| 23.2 | — | Admission test / interview schedule | ⬜ Not started |  |
| 23.3 | — | Admission fee payment | ⬜ Not started |  |
| 23.4 | — | Convert applicant to student + parent | ⬜ Not started |  |
| 24.1 | — | Polls | ⬜ Not started |  |
| 24.2 | — | Satisfaction surveys | ⬜ Not started |  |
| 24.3 | — | Suggestions box | ⬜ Not started |  |
| 24.4 | F46 | Complaint tracking | ✅ Done | Built 2026-12-25: status, reply-by date and answer for parents and the office. Demo approved 2026-12-25. |
| 25.1 | F10 | Staff notices (staff-only circulars) | ✅ Done | Audience "all teachers" / one teacher; teacher inbox. |
| 25.2 | — | Staff directory | ⬜ Not started |  |
| 25.3 | — | Lesson plans / syllabus coverage | ⬜ Not started |  |
| 25.4 | F6, F9, F26 | Class strength and student list | 🟡 Partial | Student lists in attendance/marks; class snapshot on dashboard. No standalone list screen. |
| 25.5 | F3 | Teacher-as-parent with logged edits | ✅ Done | Explicit mode switch; changes audited. |
| 25.6 | F40 | Staff leave and substitution | ✅ Done | Built 2026-12-24: the office sees every lesson to cover and which teachers are free. Demo approved 2026-12-25. |
| 26.1 | F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12, F13 | Web admin portal | ✅ Done | Students, classes, subjects, contacts, attendance, announcements, leave, calendar, services, exams. |
| 26.2 | — | Multi-school dashboard | 🚫 Out of scope | Single-school locked decision. |
| 26.3 | F6, F10 | Reports (attendance, fees, reach, adoption, PTM) | 🟡 Partial | Attendance views and announcement overview; no fees/adoption/PTM reports. |
| 26.4 | F28 | Consent dashboard | ✅ Done | Admin Privacy page: status per child and purpose, search, sort, history. |
| 26.5 | F3, F4 | Role and permission management | 🟡 Partial | Fixed roles; admins/teachers can be created and deactivated. No custom permissions. |
| 26.6 | — | SMS / push credits and usage | ⬜ Not started |  |
| 26.7 | — | Board-specific settings (State/CBSE/ICSE) | ⬜ Not started |  |
| 26.8 | — | Data export for the school | ⬜ Not started |  |
| 26.9 | — | Vendor support access, time-limited and logged | ⬜ Not started |  |
| 27.1 | F44 | Today's trips and route in Malayalam | ✅ Done | Built 2026-12-25: one route per link, in both languages. Demo approved 2026-12-25. |
| 27.2 | F44 | Start / end trip with location | ✅ Done | Built 2026-12-25: see 14.1. Demo approved 2026-12-25. |
| 27.3 | F51 | Student list per stop; mark boarded/dropped | ✅ Done | Built 2026-12-25: sent as one list per stop, and can be corrected. Demo approved 2026-12-25. |
| 27.4 | — | Navigation to next stop | ⚠️ Differs | F44 shows the next stop, without directions. |
| 27.5 | F51 | SOS button and call admin | ✅ Done | Built 2026-12-25: also calls 112 and the office number. Demo approved 2026-12-25. |
| 27.6 | F60 | Offline mode queue | ✅ Done | Built 2026-12-26: stops, lists, reports and the end of the trip are sent later with the right time. Demo approved 2026-12-26. |
| 27.7 | F44 | Report delay/breakdown | ✅ Done | Built 2026-12-25: late, broken down, route changed. Demo approved 2026-12-25. |
| 27.8 | F60 | Driver leave request | ✅ Done | Built 2026-12-26: on the driver's own page, without a reason. Demo approved 2026-12-26. |
| 28.1 | F1 | Mobile app (Android + iOS), small, works on 3G | 🟡 Partial | React Native app for teachers and parents (no drivers). Size/3G not verified. |
| 28.2 | F1 | Web app for admin/office/transport | ✅ Done | React admin. |
| 28.3 | — | Admin emergency alerts on mobile | ⬜ Not started |  |
| 28.4 | F1 | Hosted in Indian cloud regions | ⚠️ Differs | Cloudflare Workers/D1/KV/R2 (global edge). Staging/production deploy targets were added 2026-12-21, but resource IDs are placeholders and no India data location is set. |
| 28.5 | F1 | Encryption in transit and at rest | 🟡 Partial | HTTPS via Cloudflare, plus HSTS and no-store caching on API responses (2026-12-21). At-rest relies on platform defaults, not verified. |
| 28.6 | F50 | Help centre / in-app support in Malayalam | ✅ Done | Built 2026-12-25: help on the phone before and after sign-in, for parents and teachers; parents can write to the office. Demo approved 2026-12-25. |
| 28.7 | F50 | Onboarding at PTMs via QR code | ✅ Done | Built 2026-12-25: printed slips per class, used once within 14 days, with a check question. Demo approved 2026-12-25. |
