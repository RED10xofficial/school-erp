# ClassSync — Feature List

> Single-school · DPDP-strict · Tower-phased 2026-07-16 (F17 added 2026-07-26)  
> **Note:** 17 features (>8) — enterprise ceremony; build by milestone, not all at once.

| ID | Name | Type | Milestone | Risk | Depends | One-line |
|----|------|------|-----------|------|---------|----------|
| F1 | Foundation / project scaffold | foundation | M0 | low | — | Monorepo scaffold: RN mobile, React admin, Hono on Cloudflare, D1/KV/R2, i18n (EN+ML) wiring, CI smoke |
| F2 | Auth & sessions | product | M1 | medium | F1 | Login, logout, password reset; secure session for Admin / Teacher / LinkedContact |
| F3 | RBAC & dual-role mode | product | M1 | high | F2 | Roles Admin/Teacher/LinkedContact; explicit Teacher↔LinkedContact mode switch; hard session boundary |
| F4 | Admin roster & linkage | product | M1 | high | F3 | Provision students, LinkedContacts, StudentLinks, PrimaryGuardian-at-create, classes/divisions/subjects, ClassTeacher, TeachingAssignments |
| F5 | LinkedContact child switcher & dashboard shell | product | M1 | medium | F4 | Netflix-style hill child switcher (2×2 + search when N>3); dark glass dashboard shell (score/attendance/timetable placeholders) |
| F6 | Daily attendance | product | M1 | medium | F4 | ClassTeacher marks daily attendance; ClassTeacher+Admin corrections; audit + re-notify |
| F7 | Subject chat | product | M1 | medium | F4 | Latent thread per Student×Subject; either side starts; TeachingAssignment scope; freeze blocks contacts |
| F8 | ClassTeacher class announce | product | M1 | low | F4 | ClassTeacher announces to main class/division only |
| F9 | Marks & reports publish | product | M1 | medium | F4 | TeachingAssignment draft marks/reports; LinkedContacts see only after Publish |
| F10 | Admin announcements | product | M2 | low | F4 | Admin → school / class / division / student; skip frozen contacts |
| F11 | Leave applications | product | M2 | medium | F6 | LinkedContact applies; ClassTeacher approves; Admin override; sync with attendance |
| F12 | School calendar & teacher notes | product | M2 | low | F4 | Official school/class events for LinkedContacts; teacher private notes never parent-facing |
| F13 | Extra services opt-in | product | M2 | low | F4 | Admin publishes service; opt-in + capacity + waitlist; payment offline/Admin |
| F14 | Fees & payments | product | M3 | high | F4 | Parent school fees via **Razorpay** + Admin cash; payer recorded. ClassSync ₹100–500/student license = offline invoice/NEFT (not in-app) |
| F15 | Bus roster & requests | product | M3 | medium | F4 | Bus-enrolled only: route/stop/status; request bus/route/stop; Admin approve; **no live GPS** |
| F16 | AI progress assistant | product | M4 | high | F5,F6,F9 | Parent-invoked AI; PrimaryGuardian AI consent; no names/IDs to provider; scrubbed generic signals |
| F17 | Appearance theme switcher | product | M2 | low | F5 | User-selectable **light / dark** appearance on mobile (persist preference); admin web remains light-first unless later scoped |

## Milestone intent (Tower)

| Milestone | Goal |
|-----------|------|
| **M0** | Cave scaffold (F1) |
| **M1** | Trust + daily habit: roster, auth, dual-role, attendance, subject chat, class announce, marks publish |
| **M2** | School ops + polish: Admin announce, leave, calendar, services waitlist, **theme switcher (F17)** |
| **M3** | Money & transport: fees, bus requests |
| **M4** | AI assistant (after consent/retention NFR locked) |

## Platform baseline

- Auth (F2) and RBAC/dual-role (F3) included — required by saas-web profile + roles in brief.
- Design system phase required (mobile + admin UI).
