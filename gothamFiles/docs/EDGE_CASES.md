# Edge Cases — discovery harvest

> Source: grill-with-docs session 2026-07-16; parent-home grill 2026-07-29 (F18–F21). Feed into PRD ACs at feature writing.
> Status: **spine + module grill complete**; **parent home briefing split accepted** (F18–F21 + F11 refine).

## Identity & linkage
- **[confirmed]** Adult on the app is a **LinkedContact**, not only a legal “parent”
- **[confirmed]** One LinkedContact may have **many** StudentLinks (orphanage / hostel caregiver)
- **[confirmed]** Multiple LinkedContacts per Student (e.g. mother + father); **separate logins** when requested; **Admin** creates StudentLinks
- **[confirmed]** DPDP consent via **PrimaryGuardian** (exactly one primary StudentLink per Student)
- **[confirmed]** v1: equal student-data visibility per active link; do **not** show other LinkedContacts’ personal contact details
- **[edge case]** Child switcher at high N (dozens+) — Netflix grid fails; needs search / filter / paging
- **[edge case]** Institutional caregiver leaves job — revoke all StudentLinks without wiping academic history
- **[edge case]** One household later requests a second login — split shared access without duplicating student records
- **[edge case]** Admin links wrong adult → must revoke link immediately; prior chat/notifications already delivered
- **[confirmed]** PrimaryGuardian revoked/withdraws → **freeze** all LinkedContact access until new PrimaryGuardian + consent (option A)
- **[edge case]** Reassign PrimaryGuardian (divorce / orphanage staff change) — audit old consent; new primary must re-consent; freeze window blocks app access
- **[confirmed]** Student create **requires PrimaryGuardian immediately** — incomplete onboarding blocked
- **[confirmed]** No active primary / freeze → staff ops OK; LinkedContact alerts **Admin-only queue** (option A)
- **[edge case]** Freeze mid-chat / mid-fee-flow — in-flight parent actions must fail closed, not partially succeed
- **[edge case]** Teachers/Admin may still need operational access during freeze — define staff vs LinkedContact freeze scope (staff continue; contacts blocked)
- **[confirmed]** Dual-role: **explicit mode switch** (Teacher | LinkedContact); no mixed session
- **[edge case]** Push notification while in Teacher mode for own-child LinkedContact event — must open in correct mode or force switch
- **[edge case]** Deep link / chat notification must not bypass mode boundary (IDOR)
- **[confirmed]** Tenancy: **single-school deploy** (not a multi-school SaaS product)
- **[n/a v1]** LinkedContact with children in different schools — out of scope until multi-school

## Roster & class structure
- **[confirmed]** Announce = ClassTeacher only; chat/homework/marks = TeachingAssignment; ClassTeacher roster overview read-only across subjects
- **[edge case]** Teacher is ClassTeacher but lacks TeachingAssignment for a subject — can read roster, cannot post marks/chat for that subject
- **[edge case]** ClassTeacher reassigned mid-year — announce rights move; old announcements remain historical
- **[edge case]** SubjectTeacher chats after TeachingAssignment ends — read history only, no new messages
- _(candidate)_ Student moves class mid-year — attendance, timetable, chat history ownership
- _(candidate)_ Soft-deleted teacher still has chat history with contacts

## Attendance
- **[confirmed]** v1: ClassTeacher marks **daily** attendance for main class only
- **[confirmed]** Day statuses: **Present** | **Absent** | **Leave** (teacher/Admin marks) + **Unmarked** (no row yet — display-only)
- **[confirmed]** Unmarked ≠ Absent — unmarked = roll not taken; absent = not in school and not Leave
- **[confirmed]** Pending leave request is **F11 application state**, not an attendance enum
- **[confirmed]** Parent glass calendar borders (F19): Present `success` · Leave `danger` · Absent `warning` · Unmarked past/today `info` · Future **no border** (still tappable for planned leave)
- **[confirmed]** Corrections: ClassTeacher + Admin override; audit log; re-notify LinkedContacts on status change
- **[edge case]** Substitute / ClassTeacher absent — no mark that day unless Admin temporarily assigns ClassTeacher
- **[edge case]** Correction after LinkedContact already notified — must re-notify; old push may still be on device
- **[edge case]** Student joins mid-day / late admission — attendance for prior days
- **[edge case]** Freeze (no PrimaryGuardian) — staff still marks; LinkedContact summary silent until unfrozen

## Chat
- **[confirmed]** Thread per Student × Subject (TeachingAssignment-scoped)
- **[confirmed]** Latent thread; either side may message first (when not frozen)
- **[edge case]** Multiple teachers same subject over year — same thread; new assignee continues; prior teacher loses write
- **[edge case]** Mother + father both LinkedContacts — both see/write same subject thread (equal visibility)
- **[edge case]** Freeze — LinkedContacts cannot send/receive new; teacher may still note internally or message blocked to contacts
- **[edge case]** Spam / off-topic from LinkedContact — moderation later; v1 rely on teacher mute? (note only)

## DPDP / children’s data
- **[confirmed]** Consent model: PrimaryGuardian
- **[confirmed]** AI is **parent-invoked**, on-demand only (no proactive care cards)
- **[confirmed]** Separate **PrimaryGuardian AI-purpose consent** required before any LinkedContact may invoke AI for that child
- **[confirmed]** AI provider payload: **no child names / direct identifiers** — generic de-identified signals only
- **[edge case]** Feedback text still contains the child’s name — must scrub before send
- **[edge case]** Re-identification: small class + rare mark pattern
- **[edge case]** AI chat logs retained by provider — retention, DPDP erase
- **[edge case]** Secondary LinkedContact blocked from AI until PrimaryGuardian AI consent exists
- **[edge case]** PrimaryGuardian revokes AI consent — immediate invoke block; prior transcripts policy TBD in NFR
- **[edge case]** Freeze — AI invoke blocked
- _(candidate)_ Institutional PrimaryGuardian (orphanage organisation) vs named caregiver login
- _(candidate)_ Export / erase request for student while academic year open

## Fees
- **[confirmed]** Any active LinkedContact sees dues/fines and may pay; payer recorded
- **[edge case]** Double-pay: cash at office + app before Admin sync — need idempotent ledger / Admin reconcile
- **[edge case]** Two LinkedContacts pay same due concurrently — one succeeds, one refunds/credits
- **[edge case]** Freeze — LinkedContacts cannot pay in-app; Admin may still record offline
- **[edge case]** Fine after partial payment — due recalculation visible to all links

## Bus
- **[confirmed]** v1: roster/route/stop/status + requests; **no live GPS**; bus-enrolled students only
- **[edge case]** Request approved then student leaves transport mid-term — revoke enrolment; historical requests retained
- **[edge case]** Non-bus student opens deep link to bus module — hide / 404
- **[edge case]** Duplicate stop requests from mother + father — dedupe by student+stop
- **[edge case]** Freeze — LinkedContacts cannot submit bus requests

## Leave
- **[confirmed]** ClassTeacher approves; Admin override; keep attendance consistent
- **[confirmed]** LinkedContact may request **multi-day consecutive** leave and **future planned** dates (F11); entry from F19 calendar
- **[edge case]** Leave approved after ClassTeacher already marked Present — correction flow required
- **[edge case]** Leave range overlapping Present days — block or fail clearly; approve may correct Present→Leave with audit
- **[edge case]** Two LinkedContacts submit overlapping leave — dedupe / one application per student+date range
- **[edge case]** Freeze — cannot submit leave from app

## Announcements
- **[confirmed]** Admin: school / class / division / student; ClassTeacher: main class only
- **[confirmed]** Parent inbox (F21): newest first; search title/body; chips **All · General · Marks**; home teaser = latest 3 of All (F18)
- **[confirmed]** SubjectTeacher structured **ad-hoc** marks publish auto-posts **Marks-typed** announce (F20→F21); ClassTeacher not required to re-type
- **[edge case]** Student-targeted announcement visible to all LinkedContacts of that student
- **[edge case]** Frozen contacts skipped; Admin sees undeliverable count
- **[edge case]** Edit/recall after send — v1 append correction vs delete (note for PRD)

## Extra services
- **[confirmed]** Opt-in + capacity + waitlist; payment offline/Admin in v1
- **[edge case]** Over-subscribe race — last seat; waitlist promotion
- **[edge case]** Two LinkedContacts opt-in same child — one enrolment record
- **[edge case]** Freeze — cannot opt-in; existing enrolment Admin-managed

## Calendar
- **[confirmed]** Official school/class events for LinkedContacts; teacher notes private-only
- **[edge case]** Teacher accidentally publishes private note — UI must separate “personal” vs “publish to class”
- **[edge case]** Class event after student leaves class — history vs hide

## Marks / reports
- **[confirmed]** Draft until teacher **Publish**; then visible to LinkedContacts
- **[confirmed]** **Defined exam** (F20): Admin names/orders school-year exams; subject teachers pick exam on publish; teachers do not invent defined-exam titles
- **[confirmed]** **Ad-hoc** (F20): structured publish with `exam_id` null + auto Marks announce; **excluded** from dashboard total and exam compare
- **[confirmed]** Parent home total (F18): **running sum** of published subject scores for latest defined exam with ≥1 published mark; caption `obtained / subjects published`
- **[confirmed]** Parent marks modal: previous | current | subject-wise link; subject compare selects up to **3** published defined exams
- **[edge case]** Partial publish (one subject out of exam set) — parents see uneven set; OK if labeled
- **[edge case]** Unpublish / correction after publish — re-notify; audit
- **[edge case]** ClassTeacher reads drafts across subjects; cannot publish another teacher’s subject without assignment
- **[edge case]** Freeze — LinkedContacts cannot see newly published; staff retain access
- **[edge case]** Fewer than 2 published defined exams for a subject — hide compare; show empty hint

## Parent home (F18–F21 grill 2026-07-29)
- **[confirmed]** Home is an **at-a-glance briefing** composing existing signals — not hollow homework/timetable until a teacher publish workflow exists
- **[confirmed]** M2 build order: **F20 → F21 → F19 → F11 → F18**
