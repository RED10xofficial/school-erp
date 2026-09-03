# F18 — Requirements reflect-back (sub-step 0)

> Bruce *proceed* 2026-09-03 — intent lock; ref `apps/mobile/src/assets/ref-parent-home.png`

1. **What:** LinkedContact parent home glass dashboard — hero, three KPI stats, performance charts, rank/activities, teacher announcements teaser, Timetable/Homework/Fee quick actions for the active child.
2. **Who:** LinkedContact (mobile) reads `GET /v1/linked-contact/dashboard`; data scoped to session active child; no Admin/Teacher writes on this screen.
3. **Done when:** AC 1–6 pass on device — layout matches reference mock; empty states in-card when marks/rank/activities/announcements missing.
4. **Out of scope:** Bottom tab bar redesign; custom card ordering; Services pill in quick-nav row (ref shows Timetable · Homework · Fee only).
5. **Security touch:** Session auth + active child context; dashboard builder must not leak other students' marks/attendance; KV reads only — no new SQL.
