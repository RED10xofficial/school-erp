# ClassSync — Roadmap

> From Tower-phased FEATURE_LIST. Single-school. PRDs + architecture + cave PASS.

| Milestone | Features | Outcome |
|-----------|----------|---------|
| **M0** ✅ | F1 | Scaffold ready (RN + React admin + Hono/CF) |
| **M1** ✅ | F2–F9 | Parents/teachers can trust roster, chat by subject, see attendance & published marks |
| **M2** ✅ | F10–F13, F17–F21 | School ops + parent home (F18–F21) + theme (F17) |
| **M3** | F14–F15, F25 | Fees + bus requests (no GPS; live tracking came with F44) + smart fee-reminder segments — F14 ⏸ on hold (Razorpay missing) |
| **M4** | F16, F24 | On-demand AI + admin copilot (DPDP guardrails) — F24 ⏸ on hold (to be reworked) |

## Completed

- [x] **F1** Foundation / project scaffold — demo approved 2026-07-17
- [x] **F2** Auth & sessions — demo approved 2026-07-17
- [x] **F3** RBAC & dual-role mode — demo approved 2026-07-18
- [x] **F4** Admin roster & linkage — demo approved 2026-07-18
- [x] **F5** LinkedContact child switcher & dashboard shell — demo approved 2026-07-18
- [x] **F6** Daily attendance — demo approved 2026-07-24
- [x] **F7** Subject chat — demo approved 2026-07-28
- [x] **F8** ClassTeacher class announce — demo approved 2026-07-28
- [x] **F9** Marks & reports publish — demo approved 2026-07-29
- [x] **F10** Admin announcements — demo approved 2026-08-27
- [x] **F11** Leave applications — demo approved 2026-08-28
- [x] **F12** School calendar & teacher notes — demo approved 2026-08-28
- [x] **F13** Extra services opt-in — demo approved 2026-08-29
- [x] **F19** Parent attendance glass calendar — demo approved 2026-10-08
- [x] **F20** Exam catalog & marks compare — done 2026-12-21
- [x] **F17** Appearance theme switcher — demo approved 2026-09-03
- [x] **F18** Parent home briefing — demo approved 2026-09-03
- [x] **F21** Parent announce inbox — done 2026-12-21
- [x] **F15** Bus roster & requests — demo approved 2026-12-22
- [x] **F25** Smart announcement segments (fee reminders) — demo approved 2026-12-22
- [x] **F16** AI progress assistant — demo approved 2026-12-22 with fixed-rule demo replies; go-live needs a real AI provider
- [x] **F23** Announcement custom groups — demo approved 2026-12-22 (students only)
- [x] **F27** Bulk import (catalogue 1.11) — demo approved 2026-12-23 (students with guardians, and teachers, from a CSV file)
- [x] **F28** Privacy notice and consent centre (catalogue 2.1, 2.3, 2.4, 2.5, 26.4) — demo approved 2026-12-23; go-live needs the school's approval of the notice wording
- [x] **F29** Data retention settings (catalogue 2.13, part of 7.11) — demo approved 2026-12-23; go-live needs the school to decide the periods
- [x] **F30** Parent data requests (catalogue 2.6, 2.7, 2.8, 2.10) — demo approved 2026-12-23; erasing the records came with F31
- [x] **F31** Erasing a child's records (completes catalogue 2.8) — demo approved 2026-12-23; go-live needs the school to agree what is kept
- [x] **F32** Phone notifications (catalogue 3.6, push part of 9.3, 14.7, 2.10) — demo approved 2026-12-23 with a stand-in sender; real phones need an Expo project and Apple/Google push credentials
- [x] **F33** Daily homework (catalogue 11.1, 11.3) — demo approved 2026-12-23; no attachments or homework alerts yet
- [x] **F34** Class timetable (catalogue 6.1, 6.2) — demo approved 2026-12-23; holidays, substitutions and exam timetables not covered yet
- [x] **F35** Parent–teacher meetings (catalogue 8.1, 8.2, 8.5, 8.6) — demo approved 2026-12-24; no alerts, video calls or waiting queue yet
- [x] **F36** Late arrival, early pickup and low attendance (catalogue 9.4, 9.6, 9.7) — demo approved 2026-12-24; alerts do not reach real phones yet
- [x] **F37** Exam timetable and report cards (catalogue 12.9, timetable part of 6.4 and 12.11) — demo approved 2026-12-24; simple layout, no seating plans or alerts yet
- [x] **F38** Announcement readers, confirmation, sending later and pinning (catalogue 4.3, 4.4, 4.5, 4.9) — demo approved 2026-12-24; no phone alerts yet
- [x] **F39** Child health and emergency details (catalogue 20.1–20.4) — demo approved 2026-12-24; pickup people with photos came with F53
- [x] **F40** Staff leave and substitute teachers (catalogue 6.3, 10.8, 10.9, 25.6) — demo approved 2026-12-25
- [x] **F41** Moving to a new school year (catalogue 1.9) — demo approved 2026-12-25
- [x] **F42** Certificates and document requests (catalogue 22.1, 16.14, part of 22.2) — demo approved 2026-12-25; signed by hand, no official TC form yet
- [x] **F43** Event replies and permission slips (catalogue 5.7, part of 5.8 and 5.10) — demo approved 2026-12-25; no payment in the slip, no alerts on real phones yet
- [x] **F44** Live bus tracking (catalogue 14.3, 14.14, 27.1, 27.2, 27.7, part of 14.1, 14.4, 14.7, 14.8 and 15.6) — demo approved 2026-12-25; the driver page must stay open, no alerts on real phones yet
- [x] **F45** Emergency broadcast and quiet hours (catalogue 3.5, 4.7, 7.3, 7.12, part of 3.4 and 20.7) — demo approved 2026-12-25; no SMS, no alerts on real phones yet
- [x] **F46** Chat safety and complaints (catalogue 7.8, 20.8, 24.4, part of 7.9) — demo approved 2026-12-25; no blocking of a person in chat
- [x] **F47** Photos and files in messages (part of catalogue 4.2 and 7.5) — demo approved 2026-12-25; no voice notes, video links or virus scan
- [x] **F48** One inbox and a fuller Today card (catalogue 3.1 and 3.3) — demo approved 2026-12-25
- [x] **F49** Half-day leave and private medical certificates (catalogue 10.1 and 10.11) — demo approved 2026-12-25
- [x] **F50** Help in Malayalam and joining by QR code (catalogue 28.6 and 28.7) — demo approved 2026-12-25
- [x] **F51** Bus safety (catalogue 10.5, 14.5, 14.6, 14.9, 14.15, 27.3, 27.5, part of 14.8) — demo approved 2026-12-25
- [x] **F52** Homework follow-up (catalogue 11.6) — demo approved 2026-12-25
- [x] **F53** Approved pickup people (catalogue 20.5) — demo approved 2026-12-25
- [x] **F54** Marks from Excel and grades beyond exams (catalogue 12.3, 12.10) — demo approved 2026-12-25
- [x] **F55** Class diary and what to bring (catalogue 6.6, 11.2) — demo approved 2026-12-25
- [x] **F56** Fee receipts, reductions and refunds (catalogue 16.3, 16.7, 16.11, 16.13) — demo approved 2026-12-26
- [x] **F57** Documents for each child and the school handbook (catalogue 22.3, 22.4, 22.5) — demo approved 2026-12-26
- [x] **F58** Kerala holidays and reminders (catalogue 5.2, 5.4, 5.5) — demo approved 2026-12-26
- [x] **F59** Hand in homework and study material (catalogue 11.4, 11.5, 11.8) — demo approved 2026-12-26
- [x] **F60** Buses, drivers and offers of a bus stop (catalogue 10.10, 14.12, 14.13, 15.1, 15.3, 15.5, 27.6, 27.8) — demo approved 2026-12-26

Mobile **liquid-glass design sweep** (23/23 screens) shipped 2026-08 — tracked as design work, not F22.

## Awaiting demo approval

- [ ] **F61** AI help and AI connection (catalogue 7.7, 13.3–13.5, 13.7–13.10) — built 2026-12-26; phone screens not yet checked.

## On hold

- [ ] **F14** Fees & payments — built 2026-12-21 with a dummy Razorpay checkout popup; **on hold: Razorpay missing** (no account/keys). Go-live needs real Orders API, signature check, webhook and keys.
- [ ] **F24** Admin AI copilot — built 2026-12-22 with fixed rules; **on hold: to be reworked later**, no real AI connected. Off by default, not demo approved.

## Out of scope

- [ ] ~~**F22** Mobile liquid-glass layout redesign~~ — dropped 2026-08-05 (design change ≠ product feature)

---

PRDs and demos proceed **milestone-by-milestone** unless Bruce reorders. Last synced **2026-10-08**.
