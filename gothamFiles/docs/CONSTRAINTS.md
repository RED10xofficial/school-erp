# Constraints

## Product
- **Name:** ClassSync
- **Domain:** Teacher–parent communication for a Kerala school (India) — single-school deploy
- **Clients:** React Native mobile app (Teacher, LinkedContact, dual-role) + React web app (**Admin only**)
- **Roles:** Admin, Teacher, LinkedContact (UI may say “Parent”); dual-role Teacher+LinkedContact required

## Stack & structure (Bruce declarations)
- **Frontend (web):** React
- **Frontend (mobile):** React Native
- **Backend:** Hono.js on Cloudflare
- **Data / platform:** Cloudflare D1, KV, R2 (and related CF primitives as needed)
- **Hosting:** Cloudflare

## Hard limits
- **Compliance:** Indian DPDP Act — strictly enforced; data privacy is a primary product constraint (children’s / student data)
- No scaffold or product code until discovery → PRDs → architecture → cave PASS

## Domain language (grill-resolved)
- **LinkedContact**: Login-capable adult admin-linked to one or more Students (family parent, guardian, orphanage caregiver, etc.). Avoid treating “Parent” as the only adult type.
- **StudentLink**: Admin mapping LinkedContact ↔ Student (many-to-many). One contact may cover many children (e.g. orphanage).
- **PrimaryGuardian**: Exactly one StudentLink per Student marked primary — holds DPDP consent for that child’s processing. Other links are secondary LinkedContacts.
- **ClassTeacher**: Teacher designated main for a class/division — may announce to that class only; roster overview (read) across subjects for that class.
- **SubjectTeacher**: Teacher with one or more TeachingAssignments — chat, homework, marks scoped to assignment only.
- **TeachingAssignment**: Admin mapping Teacher × Class/Division × Subject — write/chat scope.
- **Parent** (UI label only): Marketing/UI word for LinkedContact — not a separate entity.
- **User**: Authenticated account; may hold Teacher and/or LinkedContact capabilities (mode switch).

## Auth & data
- Admin provisions teachers, LinkedContacts, students; creates StudentLinks; classes, divisions, subjects, assignments
- Multiple LinkedContacts per Student allowed (e.g. mother + father); each has a **separate login** when requested; Admin creates links
- Admin designates **PrimaryGuardian** on StudentLink; that contact’s consent governs DPDP for the student; secondary links may access after Admin link + notice, but cannot alone authorize processing
- **Student create requires PrimaryGuardian immediately** — Admin cannot complete student onboarding without an active primary StudentLink
- If PrimaryGuardian is revoked or withdraws consent: **freeze** all LinkedContact access to that student until Admin assigns a new PrimaryGuardian and consent is recorded (no soft continue)
- While frozen / no active primary: staff ops may continue; **LinkedContact alerts stay silent**; Admin sees unlinked/frozen queue (no parent push)
- v1 visibility: each active StudentLink sees the same student academic/comms data; LinkedContacts must not expose each other’s personal contact details (DPDP)
- Multi-child switcher when LinkedContact has >1 StudentLink (must scale past “2 kids at home” — orphanage fan-out)
- Teacher may also be a LinkedContact — **explicit mode switch** after login on **mobile only** (Teacher | LinkedContact); hard session boundary; child switcher only in LinkedContact mode
- **Platform split:** Admin operations (roster, fees ledger, announcements publish, bus approve, etc.) → **web**. Teacher day-to-day (attendance, chat, class announce, marks) and LinkedContact (child dashboard, pay fees, leave, AI) → **mobile**. Web login rejects non-Admin accounts (`X-Client: web`).
- **Announce** = ClassTeacher of that class/division only
- **Chat / homework / marks** = scoped to TeachingAssignment (teacher × class × subject)
- ClassTeacher gets **roster overview** (read) for main class across subjects; writes still follow TeachingAssignment
- Bus features only for students who use school transport
- All linkage and processing under Indian DPDP

## Tenancy
- **Single-school deploy** — one School per ClassSync installation. Locked: not a SaaS tenancy product.
- Admin, Teachers, LinkedContacts, Students all belong to that one School
- Keep `project.multi_tenant: false`. Do not add `tenant_id`, row-level tenancy, or multi-school routing.

## Tower
- Spine Tower accepted 2026-07-16; **full module Tower** 2026-07-16 — Barbara: proceed with **phased** FEATURE_LIST
- Kill watch: Admin cannot run PrimaryGuardian + TeachingAssignments + fee ledger + publish discipline in week one → abandon to WhatsApp/Excel
- AI: on-demand + separate consent + no names in payload — still DPDP-sensitive (re-ID, provider logs)
- FEATURE_LIST next when Bruce says *proceed*

## Modules (grill-resolved)
- **Attendance (v1):** ClassTeacher marks **daily** attendance for their main class only; no period-level attendance in v1
- **Attendance corrections:** ClassTeacher amends routinely; Admin may override; every change audited; LinkedContacts re-notified on status change
- **Chat (v1):** Thread per **Student × Subject**; participants = LinkedContacts for that student + teacher(s) with TeachingAssignment for that subject; thread becomes read-only when assignment ends
- **Chat start:** Latent thread when TeachingAssignment + Student exist; **either side may message first**; blocked when StudentLink frozen / no active PrimaryGuardian
- **Fees (v1):** Any active LinkedContact sees dues/fines and may pay; each payment records payer LinkedContact; Admin may record cash/offline payment
- **Bus (v1):** For bus-enrolled students only — show assigned route/stop/status; LinkedContacts may request bus / new route / new stop; Admin approves. **No live GPS tracking** until hardware/partner locked
- **Leave (v1):** LinkedContact applies; **ClassTeacher** approves/rejects; **Admin** may override; approved leave must stay consistent with attendance status
- **AI progress (v1):** LinkedContact **invokes** AI (on-demand only — no proactive care cards). **PrimaryGuardian** must accept a separate AI-purpose notice before any LinkedContact may invoke AI for that child. **No child names** (or other direct identifiers) in the AI provider payload — generic / de-identified signals only; local UI may show the name. Scrub names from feedback text before send.
- **Announcements:** Admin → school / class / division / individual student; ClassTeacher → main class only. Deliver to LinkedContacts of targeted students; skip frozen contacts.
- **Extra services (v1):** Admin publishes service; LinkedContacts **opt-in** with **capacity + waitlist**; payment offline/Admin (not full in-app enrol+pay yet)
- **Calendar (v1):** LinkedContacts see **school/class official events** (Admin / authorized publish). Teachers may keep **private notes** on calendar — visible only to that teacher, never to LinkedContacts.
- **Marks / reports (v1):** Subject teacher uploads via TeachingAssignment as **draft**; LinkedContacts see results only after teacher **Publish**. Staff may view drafts per role scope.

## Commercial (Bruce-declared)
- **Buyer:** School (B2B) — ClassSync provides the app to the school
- **Pricing:** Per-student remittance to ClassSync of **₹100–₹500 per student**; school sets the amount within that band
- School fee collection from parents (F14) is separate from ClassSync license remittance
- **Selling points:** bilingual **English + Malayalam** and strict **DPDP** compliance

## Internationalisation
- **Required at launch:** English and Malayalam (UI + parent-facing content paths). Not English-only v1.

## Payments (Bruce-declared)
- **F14 parent school fees:** **Razorpay** in-app + Admin cash/offline recording
- **ClassSync license remittance (₹100–500/student):** **offline** — invoice / NEFT from school (not in-app checkout in v1)

## Open (not yet locked)
- Live bus GPS (deferred)
- AI prompt/log retention policy (NFR)
