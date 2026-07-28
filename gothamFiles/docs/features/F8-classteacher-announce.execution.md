# F8 — ClassTeacher class announce — Execution packet

> Compact anchor for LEAN loops. PRD: `F8-classteacher-announce.md`. Screen map: `gothamFiles/design/F8/screen-map.md`.

## Mission

Mobile announcements: ClassTeacher publishes to their main class/division only; active LinkedContacts read; frozen skipped with counts; history survives reassignment.

## Done when

- [AC 1] ClassTeacher can create an announcement targeted at their main class/division only.
- [AC 2] LinkedContacts of students in that class (non-frozen) receive/see the announcement.
- [AC 3] Teacher who is not ClassTeacher of that class receives 403 on create.
- [AC 4] Announcements for other classes are not creatable by this teacher via this feature.
- [AC 5] Historical announcements remain visible after ClassTeacher reassignment; new creates use the new ClassTeacher.
- [AC 6] Frozen contacts are skipped; creator sees undeliverable/skipped count ≥ 0.
- [AC 7] Empty body or missing title returns 422.

## Deliverables

| Layer | Path |
|-------|------|
| OpenAPI | `gothamFiles/openapi/f8.yaml` |
| Backend | `apps/api/src/modules/announcements/` (teacher create/list, linked-contact feed, scope, freeze skip, rate limit) |
| DB | Drizzle — `announcements`, `announcement_targets` |
| Mobile teacher | `TeacherMoreScreen` → `TeacherAnnounceList` + `TeacherAnnounceCompose` |
| Mobile parent | `ParentAnnouncementsScreen` (+ Home / dashboard link) |
| i18n | `packages/i18n` — `teacher.announce.*`, `parent.announce.*` |
| Tests | `apps/api/src/modules/announcements/f8-announce.test.ts` |

## Security touch

ClassTeacher mode; `class_teachers` scope; plain-text body (XSS); IDOR on feed/create; rate limit create; frozen skip fail-closed.

## STOP WHEN

All AC tests green, OpenAPI routes implemented, teacher + parent surfaces wired, Fox `--verify` PASS, Bruce demo *I approve*.

## DO NOT

- Admin audience picker (F10)
- SubjectTeacher publish
- HTML bodies / attachments
- Silent edit of sent announcements (correction follow-up only)
- Netflix-style visual redesign
