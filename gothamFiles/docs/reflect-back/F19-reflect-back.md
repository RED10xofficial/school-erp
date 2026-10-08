# F19 — Requirements reflect-back (sub-step 0)

> Bruce *proceed* 2026-09-03 — intent lock

1. **What:** LinkedContact month attendance calendar on mobile — glass month grid with color-bordered day cells (present / absent / leave / unmarked); prev/next month navigation; future dates open F11 leave apply with that date prefilled.
2. **Who:** LinkedContact only; active child from session; reads extended `GET /v1/linked-contact/attendance?month=YYYY-MM`; no Admin/Teacher surfaces in this feature.
3. **Done when:** AC 1–4 pass on device — month renders with correct borders; past statuses match API; future tap routes to leave apply; month navigation loads adjacent months smoothly.
4. **Out of scope:** Teacher calendar; yearly summary; showing pending leave as attendance status (F11 AC9 — approved leave only).
5. **Security touch:** Session auth + active child scope; frozen child 403 → banner; calendar must not leak other students' attendance.
