# F10 — Admin announcements — Execution packet

> Compact anchor for LEAN loops. PRD: `F10-admin-announcements.md`. Screen map: `gothamFiles/design/F10/screen-map.md`.

## Mission

Admin publishes school / class / division / student announcements; active LinkedContacts read via the F8 parent feed; frozen contacts skipped with counts; corrections are follow-up rows.

## Done when

- [AC 1] Admin can create announcements with audience: school | class | division | student | all_teachers | teacher.
- [AC 2] Non-frozen LinkedContacts of targeted students see the announcement.
- [AC 3] Frozen contacts are skipped; Admin sees skipped/undeliverable count.
- [AC 4] Non-Admin receives 403 on create.
- [AC 5] Student-targeted announcement is visible to all active LinkedContacts of that student.
- [AC 6] Invalid audience reference (unknown class id) returns 422.
- [AC 7] v1 edit after send creates a correction/follow-up announcement linked to original (no silent rewrite).

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f10.yaml` |
| Backend | `apps/api/src/modules/announcements/` (admin create/list, audience resolve, freeze skip, parent feed extend) |
| Admin web | `/admin/announcements` — PageLayout + DataTable + SidePanel compose |
| Mobile parent | reuse F8 `ParentAnnouncementsScreen` |
| i18n | `packages/i18n` — `admin.announce.*` |
| Tests | `apps/api/src/modules/announcements/f10-admin-announce.test.ts` |

## Security touch

Admin-only write; LinkedContact read scoped to active child; plain-text title/body (XSS); IDOR on audience ids; rate limit create; freeze skip fail-closed.

## STOP WHEN

All AC tests green, OpenAPI routes in source, admin + parent surfaces wired, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- ClassTeacher announce (F8)
- SMS / push provider
- F21 search/chips inbox UX
- Silent rewrite of sent announcements
- New layout primitives on admin web
