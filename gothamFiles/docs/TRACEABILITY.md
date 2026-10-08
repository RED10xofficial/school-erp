# Traceability — ClassSync

| F | AC | Test | OpenAPI |
|---|-----|------|---------|
| F1 | 1. Repo contains apps/mobile, apps/admin, apps/api that boot | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 2. API deploys to Cloudflare Workers with D1, KV, R2 bindings | apps/api/src/f1-scaffold.test.ts | GET /v1/health |
| F1 | 3. i18n keys load for English and Malayalam in admin and mobile | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 4. CI runs smoke job typecheck or builds API + admin | apps/api/src/f1-scaffold.test.ts | — |
| F1 | 5. No product business routes beyond health/ready | apps/api/src/f1-scaffold.test.ts | GET /v1/health |
| F2 | 1. Valid credentials → session + GET /v1/me | apps/api/src/modules/auth/f2-auth.test.ts | POST /v1/auth/login, GET /v1/me |
| F2 | 2. Invalid credentials → 401; no session | apps/api/src/modules/auth/f2-auth.test.ts | POST /v1/auth/login |
| F2 | 3. Logout invalidates current session | apps/api/src/modules/auth/f2-auth.test.ts | POST /v1/auth/logout, GET /v1/me |
| F2 | 4. Reset token issued; set password once | apps/api/src/modules/auth/f2-auth.test.ts | POST /v1/auth/forgot-password, POST /v1/auth/reset-password |
| F2 | 5. Unauthenticated protected → 401 | apps/api/src/modules/auth/f2-auth.test.ts | GET /v1/me |
| F2 | 6. HttpOnly cookie (web) / Bearer (mobile) | apps/api/src/modules/auth/f2-auth.test.ts | POST /v1/auth/login |
| F2 | 7. Multi-device; logout scopes to session | apps/api/src/modules/auth/f2-auth.test.ts | POST /v1/auth/login, POST /v1/auth/logout |
| F2 | 8. Expired/reused reset token → 422 | apps/api/src/modules/auth/f2-auth.test.ts | POST /v1/auth/reset-password |
| F3 | 1. User has ≥1 capability | apps/api/src/modules/auth/f3-rbac.test.ts | GET /v1/me |
| F3 | 2. Admin routes → 403 for non-Admin | apps/api/src/modules/auth/f3-rbac.test.ts | GET /v1/rbac/admin-only |
| F3 | 3. Teacher routes → 403 for LinkedContact-only | apps/api/src/modules/auth/f3-rbac.test.ts | POST /v1/rbac/teacher-only |
| F3 | 4. Dual-role must select mode | apps/api/src/modules/auth/f3-rbac.test.ts | GET /v1/me, POST /v1/mode |
| F3 | 5. Cross-mode API → 403 | apps/api/src/modules/auth/f3-rbac.test.ts | POST /v1/mode, GET /v1/rbac/linked-contact-only |
| F3 | 6. Mode switch audit-logged | apps/api/src/modules/auth/f3-rbac.test.ts | POST /v1/mode |
| F3 | 7. Deep link IDOR guard (wrong mode) | apps/api/src/modules/auth/f3-rbac.test.ts | GET /v1/rbac/linked-contact-only |
| F3 | 8. Admin access + parent mode switch | apps/api/src/modules/auth/f3-rbac.test.ts | GET /v1/rbac/admin-only, GET /v1/rbac/linked-contact-only |
| F4 | 1. Admin CRUD teacher and linked-contact accounts | apps/api/src/modules/roster/f4-roster.test.ts | POST/PATCH /v1/admin/roster/teachers, POST/PATCH /v1/admin/roster/linked-contacts |
| F4 | 2. Student create requires PrimaryGuardian in same transaction | apps/api/src/modules/roster/f4-roster.test.ts | POST /v1/admin/roster/students |
| F4 | 3. Exactly one PrimaryGuardian; reassignment with consent | apps/api/src/modules/roster/f4-roster.test.ts | POST /v1/admin/roster/students/{id}/reassign-primary |
| F4 | 4. Classes, subjects, ClassTeachers, TeachingAssignments | apps/api/src/modules/roster/f4-roster.test.ts | POST /v1/admin/roster/classes, /subjects, /class-teachers, /teaching-assignments |
| F4 | 5. Many-to-many StudentLinks | apps/api/src/modules/roster/f4-roster.test.ts | POST /v1/admin/roster/student-links |
| F4 | 6. Primary revoke freezes LinkedContact access | apps/api/src/modules/roster/f4-roster.test.ts | POST /v1/admin/roster/student-links/{id}/revoke-primary, GET /v1/linked-contact/students/{id} |
| F4 | 7. LinkedContact view omits other contacts PII | apps/api/src/modules/roster/f4-roster.test.ts | GET /v1/linked-contact/students/{id} |
| F4 | 8. Wrong-adult link revocable immediately | apps/api/src/modules/roster/f4-roster.test.ts | DELETE /v1/admin/roster/student-links/{id} |
| F4 | 9. Revoke links preserves student history | apps/api/src/modules/roster/f4-roster.test.ts | DELETE /v1/admin/roster/student-links/{id}, GET /v1/admin/roster/students |
| F4 | 10. Student without PrimaryGuardian → 422 | apps/api/src/modules/roster/f4-roster.test.ts | POST /v1/admin/roster/students |
| F5 | 1. Single active link skips switcher; dashboard loads | apps/api/src/modules/parent/f5-parent.test.ts | GET /v1/linked-contact/children, PUT /v1/me/active-child, GET /v1/linked-contact/dashboard |
| F5 | 2. Multiple active links listed in switcher | apps/api/src/modules/parent/f5-parent.test.ts | GET /v1/linked-contact/children |
| F5 | 3. Active child context on session + GET /v1/me | apps/api/src/modules/parent/f5-parent.test.ts | PUT /v1/me/active-child, GET /v1/me |
| F5 | 4. Search when count > threshold | apps/api/src/modules/parent/f5-parent.test.ts | GET /v1/linked-contact/children?q= |
| F5 | 5. Dashboard shell placeholder sections | apps/api/src/modules/parent/f5-parent.test.ts | GET /v1/linked-contact/dashboard |
| F5 | 6. Frozen students omitted; all frozen empty | apps/api/src/modules/parent/f5-parent.test.ts | GET /v1/linked-contact/children |
| F5 | 7. Paginated children list (high N) | apps/api/src/modules/parent/f5-parent.test.ts | GET /v1/linked-contact/children?cursor=&limit= |
| F5 | 8. Active child without link → 403 | apps/api/src/modules/parent/f5-parent.test.ts | PUT /v1/me/active-child |
| F5 | 1–8 (mobile) | apps/mobile/src/screens/ParentShell.tsx, ParentSwitchScreen.tsx, ParentHomeScreen.tsx | LinkedContact shell: auto-skip, switcher, tabs, dashboard placeholders |
| F6 | 1. Only ClassTeacher can submit daily attendance | apps/api/src/modules/attendance/f6-attendance.test.ts | GET/PUT /v1/teacher/attendance |
| F6 | 2. Marks Present/Absent/Leave per student | apps/api/src/modules/attendance/f6-attendance.test.ts | PUT /v1/teacher/attendance |
| F6 | 3. ClassTeacher correction writes audit | apps/api/src/modules/attendance/f6-attendance.test.ts | PATCH /v1/teacher/attendance/{studentId} |
| F6 | 4. Admin override audited | apps/api/src/modules/attendance/f6-attendance.test.ts | GET /v1/admin/attendance, POST /v1/admin/attendance/override |
| F6 | 5. Re-notify on visible change; dashboard today status | apps/api/src/modules/attendance/f6-attendance.test.ts | PUT /v1/teacher/attendance, GET /v1/linked-contact/dashboard, GET /v1/linked-contact/attendance |
| F6 | 6. Frozen — staff marks OK; parent read 403 | apps/api/src/modules/attendance/f6-attendance.test.ts | PUT /v1/teacher/attendance, GET /v1/linked-contact/attendance |
| F6 | 7. No ClassTeacher — submit rejected | apps/api/src/modules/attendance/f6-attendance.test.ts | GET/PUT /v1/teacher/attendance |
| F6 | 8. Mid-year admission — prior days unmarked | apps/api/src/modules/attendance/f6-attendance.test.ts | GET /v1/teacher/attendance?date= |
| F6 | 9. Correction after notify audits + re-notifies | apps/api/src/modules/attendance/f6-attendance.test.ts | PATCH /v1/teacher/attendance/{studentId} |
| F7 | 1. Latent thread student × subject with TeachingAssignment | apps/api/src/modules/chat/f7-chat.test.ts | POST /v1/chat/threads |
| F7 | 2. Assigned SubjectTeacher may send | apps/api/src/modules/chat/f7-chat.test.ts | POST /v1/chat/threads/{threadId}/messages |
| F7 | 3. Active LinkedContact send/read when not frozen | apps/api/src/modules/chat/f7-chat.test.ts | POST/GET /v1/chat/threads/{threadId}/messages |
| F7 | 4. Either side may send first message | apps/api/src/modules/chat/f7-chat.test.ts | POST /v1/chat/threads/{threadId}/messages |
| F7 | 5. Assignment end — write banned; history readable | apps/api/src/modules/chat/f7-chat.test.ts | POST/GET /v1/chat/threads/{threadId}/messages |
| F7 | 6. Frozen LinkedContact send/receive → 403 | apps/api/src/modules/chat/f7-chat.test.ts | POST/GET /v1/chat/threads/{threadId}/messages |
| F7 | 7. Mother and father share same thread id | apps/api/src/modules/chat/f7-chat.test.ts | POST /v1/chat/threads |
| F7 | 8. Teacher without TeachingAssignment → 403 on send | apps/api/src/modules/chat/f7-chat.test.ts | POST /v1/chat/threads/{threadId}/messages |
| F7 | 9. Mid-freeze in-flight send fails closed | apps/api/src/modules/chat/f7-chat.test.ts | POST /v1/chat/threads/{threadId}/messages |
| F8 | 1. ClassTeacher create for main class/division only | apps/api/src/modules/announcements/f8-announce.test.ts | POST /v1/teacher/announcements |
| F8 | 2. LinkedContacts (non-frozen) see announcement | apps/api/src/modules/announcements/f8-announce.test.ts | GET /v1/linked-contact/announcements |
| F8 | 3. Non–ClassTeacher → 403 on create | apps/api/src/modules/announcements/f8-announce.test.ts | POST /v1/teacher/announcements |
| F8 | 4. No other-class create via this feature | apps/api/src/modules/announcements/f8-announce.test.ts | POST /v1/teacher/announcements |
| F8 | 5. Historical list after publish; reassignment uses new CT for create | apps/api/src/modules/announcements/f8-announce.test.ts | GET /v1/teacher/announcements |
| F8 | 6. Frozen skipped count; parent feed 403 when frozen | apps/api/src/modules/announcements/f8-announce.test.ts | POST /v1/teacher/announcements, GET /v1/linked-contact/announcements |
| F8 | 7. Empty title/body → 422 | apps/api/src/modules/announcements/f8-announce.test.ts | POST /v1/teacher/announcements |
| F8 | E2E journey (live API) | e2e/F8-classteacher-announce.e2e.ts | admin roster → teacher publish → parent feed |
| F8 | E2E mobile smoke (Maestro) | e2e/mobile/F8-classteacher-announce.yaml | teacher More → Announcements |
| F9 | 1. TeachingAssignment teacher draft write | apps/api/src/modules/marks/f9-marks.test.ts | PUT /v1/teacher/marks/assignments/{assignmentId}/entries/{studentId} |
| F9 | 2. LinkedContact cannot read draft | apps/api/src/modules/marks/f9-marks.test.ts | GET /v1/linked-contact/marks, GET /v1/linked-contact/marks/{subjectId} |
| F9 | 3. Publish then LinkedContact read | apps/api/src/modules/marks/f9-marks.test.ts | POST /v1/teacher/marks/assignments/{assignmentId}/publish |
| F9 | 4. ClassTeacher overview read (staff) | apps/api/src/modules/marks/f9-marks.test.ts | GET /v1/teacher/marks/class-overview |
| F9 | 5. Publish audited / notify | apps/api/src/modules/marks/f9-marks.test.ts | POST …/publish |
| F9 | 6. Partial publish per subject | apps/api/src/modules/marks/f9-marks.test.ts | GET /v1/linked-contact/marks |
| F9 | 7. Frozen LinkedContact → 403 | apps/api/src/modules/marks/f9-marks.test.ts | GET /v1/linked-contact/marks |
| F9 | 8. No assignment → 403 write | apps/api/src/modules/marks/f9-marks.test.ts | PUT /v1/teacher/marks/assignments/{assignmentId}/entries/{studentId} |
| F10 | 1. Admin create audience school \| class \| division \| student \| all_teachers \| teacher | apps/api/src/modules/announcements/f10-admin-announce.test.ts | POST /v1/admin/announcements, GET /v1/admin/announcements, GET /v1/teacher/announcements/inbox |
| F10 | 2. Non-frozen LinkedContacts of targeted students see announcement | apps/api/src/modules/announcements/f10-admin-announce.test.ts | GET /v1/linked-contact/announcements |
| F10 | 3. Frozen contacts skipped; Admin sees skipped/undeliverable count | apps/api/src/modules/announcements/f10-admin-announce.test.ts | POST /v1/admin/announcements |
| F10 | 4. Non-Admin receives 403 on create | apps/api/src/modules/announcements/f10-admin-announce.test.ts | POST /v1/admin/announcements |
| F10 | 5. Student-targeted visible to all active LinkedContacts | apps/api/src/modules/announcements/f10-admin-announce.test.ts | GET /v1/linked-contact/announcements |
| F10 | 6. Invalid audience reference (unknown class id) → 422 | apps/api/src/modules/announcements/f10-admin-announce.test.ts | POST /v1/admin/announcements |
| F10 | 7. Correction/follow-up linked to original (no silent rewrite) | apps/api/src/modules/announcements/f10-admin-announce.test.ts | POST /v1/admin/announcements, GET /v1/admin/announcements |
| F11 | 1. LinkedContact submits multi-day future leave with reason | apps/api/src/modules/leave/f11-leave.test.ts | POST /v1/linked-contact/leave-applications |
| F11 | 2. ClassTeacher approve or reject | apps/api/src/modules/leave/f11-leave.test.ts | POST /v1/teacher/leave-applications/{applicationId}/decision |
| F11 | 3. Admin override approve/reject; action audited | apps/api/src/modules/leave/f11-leave.test.ts | POST /v1/admin/leave-applications/{applicationId}/decision |
| F11 | 4. On approve, attendance reflects Leave | apps/api/src/modules/leave/f11-leave.test.ts | POST /v1/teacher/leave-applications/{applicationId}/decision |
| F11 | 5. Frozen student/contact cannot submit → 403 | apps/api/src/modules/leave/f11-leave.test.ts | POST /v1/linked-contact/leave-applications |
| F11 | 6. Overlapping open application rejected → 409 | apps/api/src/modules/leave/f11-leave.test.ts | POST /v1/linked-contact/leave-applications |
| F11 | 7. Approve after Present marked → correction audited | apps/api/src/modules/leave/f11-leave.test.ts | POST /v1/teacher/leave-applications/{applicationId}/decision |
| F11 | 8. Reject leaves attendance unchanged | apps/api/src/modules/leave/f11-leave.test.ts | POST /v1/teacher/leave-applications/{applicationId}/decision |
| F11 | 9. Pending leave not attendance status until approved (F19 calendar) | apps/api/src/modules/leave/f11-leave.test.ts | GET /v1/linked-contact/attendance |
| F13 | 1. Admin creates service with capacity and open status | apps/api/src/modules/services/f13-services.test.ts | POST /v1/admin/services |
| F13 | 2. LinkedContact opts in while seats remain | apps/api/src/modules/services/f13-services.test.ts | POST /v1/linked-contact/services/{serviceId}/opt-in |
| F13 | 3. Full capacity joins waitlist in order | apps/api/src/modules/services/f13-services.test.ts | POST /v1/linked-contact/services/{serviceId}/opt-in |
| F13 | 5. Two LinkedContacts same child → one enrolment | apps/api/src/modules/services/f13-services.test.ts | POST /v1/linked-contact/services/{serviceId}/opt-in |
| F13 | 6. Frozen contact cannot opt in → 403 | apps/api/src/modules/services/f13-services.test.ts | POST /v1/linked-contact/services/{serviceId}/opt-in |
| F13 | 7. Last seat race — second family waitlisted | apps/api/src/modules/services/f13-services.test.ts | POST /v1/linked-contact/services/{serviceId}/opt-in |
| F13 | 8. Admin promotes waitlist when seat frees | apps/api/src/modules/services/f13-services.test.ts | POST /v1/admin/services/{serviceId}/promote-waitlist |
| F13 | 4. Service payment collection owned by F14; F13 has no payment flows | apps/api/src/modules/services/f13-services.test.ts | POST /v1/linked-contact/services/{serviceId}/opt-in |
| F13 | 9. fee_amount_paise informational until F14 ships | apps/api/src/modules/services/f13-services.test.ts | POST /v1/admin/services |
| F13 | 10. Class-scoped audience — eligible vs 403 | apps/api/src/modules/services/f13-services.test.ts | GET/POST /v1/linked-contact/services |
| F12 | 1. Admin publishes official calendar events visible to LinkedContacts | apps/api/src/modules/calendar/f12-calendar.test.ts | POST /v1/admin/calendar/events |
| F12 | 2. LinkedContacts see official events; never teacher private notes | apps/api/src/modules/calendar/f12-calendar.test.ts | GET /v1/linked-contact/calendar |
| F12 | 3. Teacher private notes visible only to that teacher | apps/api/src/modules/calendar/f12-calendar.test.ts | POST /v1/teacher/calendar/notes |
| F12 | 4. Private notes separate from publish-to-class | apps/api/src/modules/calendar/f12-calendar.test.ts | POST /v1/teacher/calendar/notes |
| F12 | 5. Publishing requires explicit publish flag | apps/api/src/modules/calendar/f12-calendar.test.ts | POST /v1/admin/calendar/events |
| F12 | 6. After student leaves class, past events remain as history | apps/api/src/modules/calendar/f12-calendar.test.ts | GET /v1/linked-contact/calendar |
| F26 | 1. Teacher mode default tab is Dashboard | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 2. Greeting, role label, class selector | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 3. Overview stats: students, attendance, chat threads | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 4. Attendance summary donut + present/absent/leave | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 5. Class performance chart by subject | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 6. Recent assessments chart (latest three) | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 7. Students needing attention (up to three) | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 8. Today schedule from teaching assignments | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 9. Announcements teaser + quick actions | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 10. GET /v1/teacher/dashboard aggregated payload | apps/api/src/modules/teacher/f-teacher-dashboard.test.ts | GET /v1/teacher/dashboard |
| F26 | 11. EN + ML i18n for dashboard copy | apps/mobile/src/screens/TeacherDashboardScreen.tsx | — |
| F26 | 12. Switching class refetches dashboard for division | apps/mobile/src/screens/TeacherDashboardScreen.tsx | GET /v1/teacher/dashboard?division_id= |
| F26 | 13. Secondary-class teacher sees dashboard without CT-only failures | apps/api/src/modules/teacher/f-teacher-dashboard.test.ts | GET /v1/teacher/dashboard |
| F17 | 1. LinkedContact and Teacher select light or dark in settings | apps/mobile/src/screens/F17-appearance.ui.test.ts | — |
| F17 | 2. Preference persists locally and restores on launch | apps/mobile/src/lib/appearance-storage.test.ts | — |
| F17 | 3. Admin web remains light-first | apps/mobile/src/screens/F17-appearance.ui.test.ts | — |
| F18 | 1. Hero — ClassLink brand, locale flag, time-based greeting with child name, Malayalam subtext. | apps/mobile/src/screens/F18-parent-home.ui.test.ts | GET /v1/linked-contact/dashboard |
| F18 | 2. KPI row — Marks, Attendance, Study hours stat cards with encouragement subtext. | apps/mobile/src/screens/F18-parent-home.ui.test.ts | GET /v1/linked-contact/dashboard |
| F18 | 3. Charts row — Subject Performance line chart and Recent Tests bar chart with empty states. | apps/mobile/src/screens/F18-parent-home.ui.test.ts | GET /v1/linked-contact/dashboard |
| F18 | 4. Insight row — Class rank card and Extra-Curricular activities list. | apps/mobile/src/screens/F18-parent-home.ui.test.ts | GET /v1/linked-contact/dashboard |
| F18 | 5. Teachers' Announcements — latest 3 with relative time and View all. | apps/mobile/src/screens/F18-parent-home.ui.test.ts | GET /v1/linked-contact/dashboard |
| F18 | 6. Quick actions — Timetable, Homework, Fee pills deep-link to calendar, marks, fees. | apps/mobile/src/screens/F18-parent-home.ui.test.ts | — |
| F19 | 1. Month calendar renders with date cells color-bordered by attendance status. | apps/mobile/src/components/AttendanceMonthCalendar.tsx | GET /v1/linked-contact/attendance?month= |
| F19 | 2. Past dates show present (green), absent (red), leave (amber), unmarked (gray). | apps/api/src/modules/attendance/f6-attendance.test.ts | GET /v1/linked-contact/attendance?month= |
| F19 | 3. Future dates are bare but tappable — tapping opens F11 leave application flow with date prefilled. | apps/mobile/src/screens/ParentShell.tsx | POST /v1/linked-contact/leave-applications |
| F19 | 4. Month navigation (prev/next) works smoothly. | apps/mobile/src/components/AttendanceMonthCalendar.tsx | GET /v1/linked-contact/attendance?month= |
| F21 | 1. Full announce list renders newest-first with pagination/scroll. | apps/api/src/modules/announcements/f21-parent-announce-inbox.test.ts | GET /v1/linked-contact/announcements?cursor=&limit= |
| F21 | 2. Search by keyword filters announcements. | apps/api/src/modules/announcements/f21-parent-announce-inbox.test.ts | GET /v1/linked-contact/announcements?q= |
| F21 | 3. Filter chips: All, General, Marks — filters by announcement type. | apps/api/src/modules/announcements/f21-parent-announce-inbox.test.ts | GET /v1/linked-contact/announcements?type= |
| F21 | 4. Home teaser (via F18) shows latest 3; tapping opens this inbox. | apps/api/src/modules/announcements/f21-parent-announce-inbox.test.ts | GET /v1/linked-contact/announcements?limit=3 |
