# Changelog

All notable changes to ClassSync are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- [F60] AI help — connect the school's own AI service under Settings (encrypted key, data processing agreement, fresh parent consent); teacher drafts, hard topics and corrections; parent follow-ups
- Admin password reset — People page row action sets a new one-time password for a parent or teacher, ends their sessions and is audited; 10 API tests
- [F16] AI helper for parents (demo replies, no AI service connected) — school switch, primary-guardian consent, names removed before the AI step, admin AI helper page, parent AI helper tab; 25 API tests
- [F15] Bus routes, rider roster and parent bus requests — admin Bus page, parent Bus tab, office-set route status; no GPS
- [F25] Fee reminders — announce to students with overdue fees (class/division/minimum days filters), count preview before publishing, shortcut from the Fees page; 13/13 API AC tests
- [F19] Parent attendance glass calendar — month query on linked-contact attendance API; mobile month grid with status legend; tap future day pre-fills F11 leave apply; API AC tests
- [F13] Extra services opt-in — admin publish services with audience scoping; parent opt-in/waitlist; capacity + promote; glass toast success UX; API AC tests
- Parent dashboard rebuild — reference-mock layout; hero, stat row, quick nav, announcements card (F18 WIP)
- Child picker polish — carousel cards, splash asset cleanup, switch-screen UX
- Parent chat list — target cards and thread list polish
- [F12] School calendar & teacher notes — admin publish official events; parent month view; teacher official feed + private notes (parent never sees); 4/4 API AC tests
- [F11] Leave applications — parent list/apply/edit/delete pending; teacher approve; admin override; attendance sync on approve; 11/11 API AC tests
- Mobile L3 liquid-glass design sweep — 23/23 screens; scroll-safe glass panels; cream/teal tokens
- [F10] Admin announcements — overview dashboard, history tab, targeted compose (school/class/division/student/teachers); teacher inbox; parent feed scopes; 11/11 API AC tests
- [F8] ClassTeacher class announce — teacher publish to main class/division; LinkedContact feed; frozen skip counts; 8/8 API AC tests
- [F9] Marks & reports publish — TeachingAssignment draft marks/reports; LinkedContacts see only after Publish; structured entry + publish flow
