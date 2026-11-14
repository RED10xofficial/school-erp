# F20 — Requirements reflect-back (sub-step 0)

> Alfred proceed 2026-10-08 — intent lock (extends F9 marks + F21 Marks announce)

1. **What:** Admin maintains an ordered school-year **exam catalog**. Teachers publish marks for a **defined exam** or **ad-hoc** (no exam). Parents view marks **per exam** (subject breakdown) and **compare up to three exams** side-by-side per subject.
2. **Who:** Admin (web catalog CRUD); Teacher (mobile, TeachingAssignment scope); LinkedContact (mobile, active child only).
3. **Done when:** AC 1–5 pass — catalog CRUD + order; teacher structured vs ad-hoc publish; parent exam modal + compare; ad-hoc publish creates Marks announce visible in F21.
4. **Out of scope:** Grades/ranks, report PDF export (PRD).
5. **Security touch:** Admin role for catalog; teacher assignment gate unchanged from F9; parent frozen 403; compare/catalog payloads scoped to active linked child only — no cross-student leakage.

**Spike lock:** Parent v1 uses **one compound read** (`linked-contact/marks/exams`) for catalog + compare to limit round trips (`gothamFiles/docs/spikes/F20-spike.md`).
