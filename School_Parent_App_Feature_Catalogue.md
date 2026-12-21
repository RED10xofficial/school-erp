# School–Parent App: Complete Feature Catalogue

Kerala private schools · DPDP Act 2023 / Rules 2025 compliant by design · English + Malayalam
As of 21 December 2026

**Roles:** Admin (A) · Office/Accounts (O) · Class Teacher (CT) · Subject Teacher (ST) · Transport In-charge (TI) · Driver/Attendant (D) · Parent/Guardian (P)

**Platforms**

| App | Who uses it | Why |
|---|---|---|
| **Web app** (browser, desktop or laptop) | Admin / principal, office and accounts staff, transport in-charge | Heavy work: bulk imports, fee setup, reports, live map of all buses, consent dashboard |
| **Mobile app** (Android and iOS, one app with role-based views) | Class teachers, subject teachers, parents / guardians, drivers / attendants | On the move: chat, attendance, marks, homework, bus tracking, fees, leave |

- A person with roles on both sides uses each role on its own platform. For example, a principal who is also a parent manages the school on the web and sees their own child on the mobile app.
- The driver view inside the mobile app is a simplified trip mode in Malayalam.
- Admins also get a small set of **mobile alerts** (emergency broadcasts, SOS from a bus, escalations) through the mobile app, but all management work happens on the web.

**Phase tags** (from the roadmap):
- **P0**: Foundations (Jan–Mar 2027)
- **P1**: Pilot MVP (Apr–Jun 2027)
- **P2**: Fees and transport (Jul–Oct 2027)
- **P3**: Scale (Nov 2027 onwards)
- **Later**: nice to have

---

## 1. Accounts, roles and family setup

| Feature | Who | Phase |
|---|---|---|
| Login with mobile number + OTP (no passwords) | All | P0 |
| One person, many roles (a teacher who is also a parent switches between Staff and Parent views) | All | P0 |
| Multiple children per parent, with a child switcher on the home screen | P | P0 |
| Children in different schools on the platform, in one parent account | P | Later |
| Multiple guardians per child (mother, father, grandparent, local guardian) | P, A | P0 |
| Guardian flags: consenting parent, fee payer, pickup allowed, restricted (custody cases) | A | P0 |
| Gulf/NRI parent support: notifications in the parent's time zone, international numbers | P | P1 |
| Class teacher and subject teacher assignments per academic year and section | A | P0 |
| Academic year rollover (promote students in April, archive old sections) | A | P1 |
| Staff onboarding and offboarding (access revoked on exit, threads handed over) | A | P0 |
| Bulk import of students, parents and staff from Excel or an existing ERP | A | P0 |
| Language choice per user: English / Malayalam | All | P0 |
| Accessibility: large text, screen-reader labels, voice notes | All | P1 |

## 2. Privacy and consent centre (DPDP)

| Feature | Who | Phase |
|---|---|---|
| Privacy notice in English and Malayalam, shown before data is collected | P | P0 |
| Verifiable parental consent flow (using admission records or a DigiLocker token) | P, A | P0 |
| Separate consent toggles: core school communication, photos, AI summaries, marketing | P | P0 |
| Withdraw consent as easily as giving it | P | P0 |
| Consent log per guardian, with notice version and timestamp | A | P0 |
| "My data": see what the school holds about the parent and child | P | P1 |
| Correction requests (wrong name spelling, date of birth, address) | P, A | P1 |
| Erasure request when the child leaves (except records the law requires) | P, A | P2 |
| Nominee for the parent's data | P | P2 |
| Grievance / data request tracker, with response deadlines | P, A | P1 |
| Per-event photo consent for each child | P | P1 |
| Audit log of who viewed or changed which record | A | P0 |
| Retention settings per data type (chat, GPS, medical notes, marks) | A | P0 |
| Breach response runbook and notifying the school | A | P0 |

## 3. Home screen and notifications

| Feature | Who | Phase |
|---|---|---|
| "Today" card per child: attendance, homework due, bus status, events, fees due | P | P1 |
| Teacher home: today's timetable, pending marks entry, leave requests, unread messages | CT, ST | P1 |
| Unified notification inbox with filters (academic, fees, transport, events) | All | P1 |
| Priority levels: emergency (sound, SMS fallback), important, normal | All | P1 |
| Quiet hours for parents and teachers | All | P1 |
| Notification preferences per category (except emergency and core notices) | P | P1 |
| SMS fallback for critical alerts when there's no internet | P | P1 |
| WhatsApp notification channel (optional, opt-in only) | P | Later |

## 4. Announcements and circulars

| Feature | Who | Phase |
|---|---|---|
| Broadcast to school, grade, section, bus route, club or custom list | A, CT | P1 |
| Attachments: PDF, images, video links | A, CT | P1 |
| Read receipts and "who hasn't read" list | A, CT | P1 |
| Acknowledge button for circulars that need confirmation | P | P1 |
| Scheduled sending | A, CT | P1 |
| Auto-translate a circular to Malayalam (AI draft, staff approves) | A, CT | P3 |
| Emergency broadcast: sudden holiday (rain, district collector's order), strike, bus delay | A | P1 |
| Circular archive, searchable by date and topic | P | P1 |
| Pinned notices (fee deadline, exam schedule) | A | P1 |

## 5. School calendar and events

| Feature | Who | Phase |
|---|---|---|
| Academic calendar: term dates, holidays, exams, PTMs, events | A, P | P1 |
| Kerala holidays preloaded (Onam, Vishu, Christmas, Eid, etc.), editable by the school | A | P1 |
| Class-level calendar: tests, project deadlines, field trips | CT, ST | P1 |
| Sync to the parent's phone calendar (Google / Apple) | P | P1 |
| Event reminders (day before, morning of) | P | P1 |
| Event pages: details, dress code, what to bring, timing, venue | A, P | P1 |
| RSVP for events (annual day, sports day, PTM) | P | P2 |
| Permission slips for trips and events, with digital consent and payment | P, A | P2 |
| Volunteer sign-up for parents (events, sports day) | P | Later |
| Change and cancellation alerts for events | A, P | P1 |

## 6. Timetable and daily schedule

| Feature | Who | Phase |
|---|---|---|
| Class timetable visible to parents and teachers | P, CT, ST | P1 |
| Teacher's personal timetable | ST, CT | P1 |
| Substitution / arrangement period alerts to the substitute teacher | A, ST | P2 |
| Exam timetable and seating plan | A, P | P2 |
| Special schedule days (half day, assembly, sports period changes) | A | P2 |
| "What to bring tomorrow" (books, PE uniform, project material) | CT, P | P1 |

## 7. Teacher–parent communication

| Feature | Who | Phase |
|---|---|---|
| One-to-one chat per child (parent ↔ class teacher or subject teacher) | P, CT, ST | P1 |
| No phone numbers shown either way; optional masked calling | All | P1 |
| Teacher office hours; messages outside them are delivered but not notified | CT, ST | P1 |
| Class group, announcement-only by default | CT | P1 |
| Voice notes, images, documents | All | P1 |
| Quick reply templates (absent, homework missing, please meet) | CT, ST | P1 |
| Parent message drafts by AI, in English or Malayalam (teacher sends) | CT, ST | P3 |
| Escalate to the principal with the thread attached | P, CT | P1 |
| Report / block abuse | All | P1 |
| Threads move to the new teacher when assignments change | A | P1 |
| Chat retention limits and export for the school if needed | A | P1 |
| Do-not-disturb on Sundays and holidays | CT, ST | P1 |

## 8. Parent–teacher meetings (PTM)

| Feature | Who | Phase |
|---|---|---|
| PTM schedule published per class | A, CT | P2 |
| Parents book a time slot with each teacher | P | P2 |
| Video call option for Gulf/NRI parents | P, CT | Later |
| Waiting-queue view on PTM day ("you are 3rd") | P | Later |
| Meeting notes and agreed action points, shared with the parent | CT | P2 |
| Attendance of parents at PTM | CT, A | P2 |

## 9. Attendance

| Feature | Who | Phase |
|---|---|---|
| Daily attendance by class teacher (tap list) | CT | P1 |
| Period-wise attendance (optional, for higher classes) | ST | P2 |
| Automatic "absent today" alert to parents, within minutes | P | P1 |
| Late-arrival marking and alert | CT, P | P1 |
| Monthly attendance percentage and calendar view | P | P1 |
| Low-attendance warning (below the board's minimum, e.g. 75%) | P, CT, A | P2 |
| Early pickup / gate pass: parent requests, school approves, guard verifies | P, A | P2 |
| Staff attendance (check-in) | A | Later |

## 10. Leave requests

| Feature | Who | Phase |
|---|---|---|
| Parent applies for a child's leave: dates, half/full day, reason, medical certificate | P | P1 |
| Class teacher approves / rejects / asks for details | CT | P1 |
| Long leave also goes to the principal (threshold set by the school) | A | P1 |
| Approved leave marks attendance as "leave" automatically | System | P1 |
| Bus attendant list updated for leave days | D | P2 |
| Subject teachers notified so they can share missed work | ST | P1 |
| Leave history in the attendance report | P | P1 |
| Staff leave: apply, approve, balances by leave type | CT, ST, D, A | P2 |
| Substitute teacher assignment with temporary access | A | P2 |
| Relief driver assignment; parents on that route informed | TI | P2 |
| Medical certificates visible only to the approver and class teacher; auto-deleted | System | P1 |

## 11. Homework and classwork

| Feature | Who | Phase |
|---|---|---|
| Daily homework per subject, with due date and attachments | ST, P | P1 |
| Digital diary: classwork summary for the day | ST, CT | P1 |
| Parent marks homework as seen / done | P | P1 |
| Student submissions (photo or PDF upload by the parent) | P, ST | P2 |
| Teacher checks and comments on submissions | ST | P2 |
| Missed-homework alerts after repeated misses | P | P2 |
| Holiday homework and project packs | ST | P2 |
| Study material and notes library per subject | ST, P | P2 |

## 12. Academic progress and exams

| Feature | Who | Phase |
|---|---|---|
| Marks for every test, assignment and term exam, per subject | ST, P | P2 |
| Marks entry on mobile: quick grid per section and assessment | ST | P2 |
| Bulk marks upload from Excel (web, by office staff on teachers' behalf) | O | P2 |
| Marks release control (visible to parents only after approval) | A, CT | P2 |
| Subject trend over the year (graph) | P | P2 |
| Topic / competency view: secure vs developing (CBSE competency-based, State CE/TE) | P, ST | P2 |
| Class comparison in bands only (no ranks, no other children's marks) | P | P2 |
| Teacher remarks per subject | ST | P2 |
| Report cards: generated, principal-approved, PDF download, kept across years | CT, A, P | P2 |
| Co-scholastic grades (arts, sports, values, health and physical education) | CT | P2 |
| Exam timetable, syllabus per exam, and hall tickets | A, P | P2 |
| Re-evaluation / doubt request on a mark | P, ST | Later |
| Board exam registration info (Class 10, 12) | A, P | Later |

## 13. AI insights (academic data only, pseudonymised)

| Feature | Who | Phase |
|---|---|---|
| Monthly progress summary per child, in English or Malayalam | P | P3 |
| Subjects and topics that need extra care, with the evidence shown | P, CT, ST | P3 |
| Home-practice suggestions linked to the syllabus (teacher-approved worksheets) | P | P3 |
| "Talk to the teacher" prompt when a concern is flagged | P | P3 |
| Class insight: topics most students struggled with | ST, CT | P3 |
| Students who may need support (visible only to their own teachers) | ST, CT | P3 |
| Question paper and worksheet drafts by topic and difficulty | ST | P3 |
| Report card remark drafts | CT, ST | P3 |
| Lesson plan help | ST | P3 |
| Teacher can hide or correct any insight before parents see it | CT, ST | P3 |
| School switch to turn AI on or off; parent opt-out per child | A, P | P3 |
| Safeguards: no names or personal details sent, fixed field list, no training on data, no labels, never feeds the marketplace | System | P3 |

## 14. School transport

| Feature | Who | Phase |
|---|---|---|
| Driver app: start/end trip, share location only during trips | D | P2 |
| Use the bus's existing AIS-140 GPS device where available | TI | P2 |
| Live bus location for parents: only their child's bus, only during trips | P | P2 |
| ETA to the child's stop; "bus 2 stops away" alert | P | P2 |
| Boarding and drop confirmation by the attendant (tap list, later RFID/QR card) | D, P | P2 |
| "Child not boarded" alert | P, TI | P2 |
| Bus delay / breakdown / replacement bus alert | TI, P | P2 |
| Admin live map of all buses; overspeed, deviation, long-stop and SOS alerts | TI, A | P2 |
| Driver SOS button in the app | D | P2 |
| Route, stop and pickup-time management | TI | P2 |
| Bus details for parents: vehicle number, driver first name, attendant, masked call | P | P2 |
| Driver and vehicle document expiry reminders (licence, fitness, insurance, permit) | TI | P2 |
| Vidya Vahan registration help (Kerala MVD) | TI | P2 |
| Short location history (e.g. 30–90 days) for incident review, then deleted | System | P2 |
| Trip-wise attendance of children on the bus | TI | P2 |
| Opt in / opt out of school transport, with the fee change shown | P, O | P2 |

## 15. Bus route requests

| Feature | Who | Phase |
|---|---|---|
| Parent requests a new stop or route: pin on map, shift, start date | P | P3 |
| Change-of-stop request (house shift) | P | P3 |
| Demand map that clusters requests for the transport in-charge | TI | P3 |
| Approve / reject / waitlist, with reasons | TI | P3 |
| Parent sees the new stop, pickup time and fee change, and accepts | P | P3 |
| Route-change notices to every affected parent | TI | P3 |

## 16. Fees and payments

| Feature | Who | Phase |
|---|---|---|
| Fee structure by class, term or month, with fee heads | O, A | P2 |
| Transport fee by distance slab | O | P2 |
| Concessions: sibling, staff ward, scholarship, merit, need-based | O, A | P2 |
| Pay by UPI, card or net banking through a licensed gateway, settled to the school's account | P | P2 |
| Pay for several children in one checkout; receipts per child | P | P2 |
| Partial payments and instalment plans | P, O | P2 |
| Instant digital receipts (PDF) | P | P2 |
| Due-date reminders and late-fee rules | P, O | P2 |
| Fee history and outstanding balance per child | P | P2 |
| Offline payments recorded (cash, cheque, DD) | O | P2 |
| Refunds and adjustments | O | P2 |
| Defaulter reports (office only, never shown to teachers or other parents) | O, A | P2 |
| Tally / accounting export, daily collection report | O | P2 |
| Fee certificates for income-tax claims (tuition fee) | P, O | P2 |
| Other payments: exam fee, trip fee, event fee, books, uniform | P | P2 |

## 17. Services marketplace (activities)

| Feature | Who | Phase |
|---|---|---|
| School and school-approved providers list activities (yoga, karate, music, dance, chess, coding, swimming, summer camps, tuition) | A | P3 |
| Activities tab: browse by type and age range (parent-driven, never targeted on child data) | P | P3 |
| Listing details: provider, fee, schedule, venue, safety credentials | P | P3 |
| Enrol and pay in app, with split settlement (provider, school, platform) | P | P3 |
| Separate opt-in for promotional notifications, and one-tap opt-out | P | P3 |
| Provider attendance and progress updates for enrolled children | P | Later |
| Provider verification and background checks recorded by the school | A | P3 |
| Reviews from enrolled parents | P | Later |

## 18. Clubs, sports and achievements

| Feature | Who | Phase |
|---|---|---|
| Clubs and houses: membership, schedule, notices | CT, A, P | Later |
| Sports team selection, practice schedule, match results | A, P | Later |
| Competitions and Kalolsavam / Sasthrolsavam / sports meet participation and results | A, P | Later |
| Achievements and certificates in the child's profile | CT, P | Later |
| Digital certificates (participation, merit) | A, P | Later |

## 19. Photos and media

| Feature | Who | Phase |
|---|---|---|
| Event gallery by class or event | A, CT | P2 |
| Only children with photo consent appear; others are blurred or left out | System | P2 |
| Downloads disabled by default, watermarked | A | P2 |
| Auto-delete galleries after a set period | A | Later |

## 20. Health and safety (minimal data)

| Feature | Who | Phase |
|---|---|---|
| Emergency contacts per child | P, A | P1 |
| Allergy and critical medical alert (only what staff need in an emergency) | P, CT | P2 |
| Medicine-at-school authorisation by parent | P, CT | Later |
| Sick-room visit note to parent ("sent home with fever") | A, P | Later |
| Authorised pickup persons, with photo verification at the gate | P, A | P2 |
| Visitor log for parents at the gate (optional) | A | Later |
| Emergency drill and incident notifications | A, P | P2 |
| Anti-bullying / safety concern reporting by parents (confidential) | P, A | P2 |

## 21. Canteen, store and other services

| Feature | Who | Phase |
|---|---|---|
| Weekly canteen menu | A, P | Later |
| Canteen prepaid wallet with spending limits | P | Later |
| Book and uniform orders, sizes, pickup dates | P, O | Later |
| Library: books borrowed, due dates, overdue reminders | P | Later |
| Lost and found notices | A, P | Later |

## 22. Documents and certificates

| Feature | Who | Phase |
|---|---|---|
| Request a bonafide certificate, TC, conduct certificate, fee certificate | P, O | P2 |
| Track request status and download the signed PDF | P | P2 |
| Document vault per child: report cards, certificates, receipts | P | P2 |
| School handbook, rules, uniform policy, fee policy | A, P | P1 |
| Upload documents requested by the school (Aadhaar only if legally needed; minimise) | P | P2 |

## 23. Admissions (for new families)

| Feature | Who | Phase |
|---|---|---|
| Online admission enquiry and application | P, A | Later |
| Admission test / interview schedule | A, P | Later |
| Admission fee payment | P | Later |
| Convert an admitted applicant into a student and parent account | A | Later |

## 24. Feedback and surveys

| Feature | Who | Phase |
|---|---|---|
| Polls (event dates, preferences) | A, CT, P | P2 |
| Parent satisfaction surveys (anonymous option) | A, P | P2 |
| Suggestions box | P | P2 |
| Complaint tracking with status and response time | P, A | P1 |

## 25. Staff tools

| Feature | Who | Phase |
|---|---|---|
| Staff notices (staff-only circulars) | A | P1 |
| Staff directory inside the school (role-based, no personal numbers) | CT, ST | P1 |
| Lesson plans and syllabus coverage tracker | ST | P3 |
| Class strength and student list per section | CT, ST | P1 |
| Teacher-as-parent: own child's data in Parent view only, with edits to own child's records logged | CT, ST | P0 |
| Staff leave and substitution | All staff | P2 |

## 26. Admin and management

| Feature | Who | Phase |
|---|---|---|
| Web admin portal (all management work happens here) | A, O, TI | P0 |
| Multi-school dashboard for management groups | A | P3 |
| Reports: attendance, fees, communication reach, app adoption, PTM attendance | A | P2 |
| Consent dashboard: who has consented to what | A | P0 |
| Role and permission management | A | P0 |
| Bulk SMS / push credits and usage | A | P1 |
| Board-specific settings (State, CBSE, ICSE grading and terms) | A | P1 |
| Data export for the school (DPDP portability, switching vendors) | A | P2 |
| Support access by the vendor only when the school grants it, time-limited and logged | A | P0 |

## 27. Driver app (lightweight)

| Feature | Who | Phase |
|---|---|---|
| Today's trips and route, in Malayalam | D | P2 |
| Start / end trip (location shared only during the trip) | D | P2 |
| Student list per stop with first names; mark boarded / dropped | D | P2 |
| Navigation to the next stop | D | P2 |
| SOS button and call admin | D | P2 |
| Offline mode: queue location and boarding events when the network drops | D | P2 |
| Report delay or breakdown in one tap | D | P2 |
| Driver leave request | D | P2 |

## 28. Platform and quality

| Feature | Who | Phase |
|---|---|---|
| Mobile app (Android and iOS) for teachers, parents and drivers; small download; works on 3G | CT, ST, P, D | P0 |
| Web app for admin, office and transport in-charge (desktop browsers, responsive for tablets) | A, O, TI | P0 |
| Admin emergency alerts on mobile (SOS, emergency broadcast, escalations) | A, TI | P1 |
| Hosted in Indian cloud regions | System | P0 |
| Encryption in transit and at rest | System | P0 |
| Help centre and in-app support chat in Malayalam | All | P1 |
| App onboarding at PTMs (QR code to join) | P | P1 |

---

### Not building (on purpose)

- Tracking the child's own phone, or tracking outside the school journey: not covered by the DPDP exemption.
- Rank lists or showing other children's marks to parents.
- Activity or tuition ads chosen from a child's marks, attendance, behaviour or AI insights: targeted advertising based on a child's data.
- AI labels about a child's ability, behaviour or personality.
- Direct private chat between teachers and students: child-safety risk.
- Holding fee money in the platform's own account: needs RBI payment aggregator authorisation.
