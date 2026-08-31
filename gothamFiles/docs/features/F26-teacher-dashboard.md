# F26 — Teacher dashboard (mobile)

## User Story

As a Teacher in mobile mode, I want a home dashboard for my class(es) that shows today’s attendance, class performance, students needing attention, schedule, announcements, and quick actions so I can start the day without hunting through tabs.

## Acceptance Criteria

1. Teacher mode default tab is **Dashboard** (home), not attendance.
2. Dashboard shows greeting, role label (class teacher vs secondary class), and class selector when the teacher has more than one class context (ClassTeacher and/or TeachingAssignment divisions).
3. Overview stats show student count, today present/absent, and count of parent chat threads awaiting teacher reply.
4. Attendance summary shows present % donut plus present / absent / on-leave counts for today for the selected division.
5. Class performance chart shows published marks averages by subject for the selected division (empty state when none).
6. Recent assessments chart shows up to three latest published assignment class averages (empty state when none).
7. Students needing attention lists up to three students flagged for low marks, incomplete draft work, or today absent.
8. Today’s schedule lists subject slots derived from teaching assignments (ponytail: fixed time slots until timetable feature exists).
9. Announcements teaser shows recent class announcements with link to compose; quick actions jump to attendance mark, announce compose, and chat.
10. `GET /v1/teacher/dashboard?division_id=` returns aggregated payload; 403 when not Teacher mode; 404 when teacher has no class context.
11. EN + ML i18n for all dashboard copy; role label formatted client-side from i18n keys.
12. [edge case] Switching class in selector refetches dashboard for that division only.
13. [edge case] Secondary-class teacher (TeachingAssignment only, not ClassTeacher) sees dashboard for that division without class-teacher-only actions failing silently.

## Screens

- mobile/teacher-dashboard → Teacher tab **Dashboard** · AC: 1–9, 11–13
- design ref → `gothamFiles/design/refs/teacher-dashboard-ref.jpg` · image map: `gothamFiles/.gate/ad-hoc-image-map.json`

## Edge Cases & Error States

- [edge case] No marks published → performance and assessments empty states
- [edge case] No announcements → empty state + compose CTA
- [edge case] No pending parent messages → stat shows 0
- [edge case] Teacher with no class assignment → 404 with user-facing error

## Security

- [x] Auth required: Y — Teacher mode + Teacher capability
- [x] Auth scope: divisions where caller is ClassTeacher or has active TeachingAssignment only
- [x] Input fields at risk: `division_id` query (IDOR guard)
- [x] Sensitive data in response: Y — student display names in attention list
- [x] File upload involved: N
- [x] Rate limiting needed: N
- [x] OWASP relevance: IDOR
- [x] Concurrent access risk: N

## Architecture class

- Class: crud (read aggregate)

## Non-functional

- Dashboard read composes existing KV stores (attendance, marks, chat, announce); no new write paths
- Schedule is derived placeholder until dedicated timetable feature

## Feature flag

- Required: N

## Out of Scope (this feature)

- Admin web teacher dashboard
- Real period timetable / room booking system
- Push notifications for pending messages
- Student roster CRUD from dashboard (deep-link to marks overview only)

## Risk

- Level: medium

## Dependencies

- F3 (Teacher mode), F4 (roster / ClassTeacher / TeachingAssignment), F6 (attendance), F8 (announcements read), F9 (marks), F7 (chat threads for pending count)

## Delivery note

Retroactively registered **2026-08-31** after ad-hoc build from Bruce image ref (ClassLink-style layout, ClassSync tokens). Formal demo gate pending.
