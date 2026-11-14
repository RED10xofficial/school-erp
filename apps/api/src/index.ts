import { Hono } from 'hono';
import { logger, logStartup, type LogVars } from './middleware/logger';
import { sessionAuth, type AuthVars } from './middleware/session-auth';
import { getHealth } from './modules/health/routes';
import { requireCapability, requireMode } from './middleware/rbac';
import {
  getMe,
  getRbacAdminOnly,
  getRbacLinkedContactOnly,
  postForgotPassword,
  postLogin,
  postLogout,
  postMode,
  postRbacTeacherOnly,
  postResetPassword,
} from './modules/auth/routes';
import { rateLimit } from './middleware/rate-limit';
import type { Env } from './env';
import {
  createClassRoute,
  createClassTeacherRoute,
  createDivisionRoute,
  createAdminRoute,
  createLinkedContactRoute,
  createStudentLinkRoute,
  createStudentRoute,
  createSubjectRoute,
  createTeacherRoute,
  createTeachingAssignmentRoute,
  deleteSubjectRoute,
  deleteTeachingAssignmentRoute,
  deactivateAdminRoute,
  deactivateLinkedContactRoute,
  deactivateTeacherRoute,
  getAdminStudentProfileRoute,
  getLinkedContactStudentRoute,
  listAdminsRoute,
  listClassTeachersRoute,
  listClassesRoute,
  listLinkedContactsRoute,
  listStudentsRoute,
  listSubjectsRoute,
  listTeachersRoute,
  listTeachingAssignmentsRoute,
  reassignPrimaryRoute,
  revokePrimaryGuardianRoute,
  revokeStudentLinkRoute,
  updateLinkedContactRoute,
  updateTeacherRoute,
  updateSubjectRoute,
} from './modules/roster/routes';
import {
  getLinkedContactDashboardRoute,
  listLinkedContactChildrenRoute,
  putActiveChildRoute,
} from './modules/parent/routes';
import { putAdminStudentInsightsRoute } from './modules/parent/insights-routes';
import {
  getAdminAttendanceRoute,
  getAdminDivisionAttendanceRangeRoute,
  getAdminStudentAttendanceHistoryRoute,
  getLinkedContactAttendanceRoute,
  getTeacherAttendanceRoute,
  patchTeacherAttendanceRoute,
  postAdminAttendanceOverrideRoute,
  putTeacherAttendanceRoute,
} from './modules/attendance/routes';
import {
  ensureChatThreadRoute,
  getChatThreadRoute,
  listChatMessagesRoute,
  listChatThreadsRoute,
  listLinkedContactChatTargetsRoute,
  sendChatMessageRoute,
} from './modules/chat/routes';
import {
  getAdminAnnouncementsRoute,
  postAdminAnnouncementRoute,
  requireAdminAnnounceCreate,
} from './modules/announcements/admin-announce-routes';
import {
  getLinkedContactAnnouncementsRoute,
  getTeacherAnnouncementInboxRoute,
  getTeacherAnnouncementsRoute,
  postTeacherAnnouncementRoute,
} from './modules/announcements/routes';
import {
  getLinkedContactMarkDetailRoute,
  getLinkedContactMarksRoute,
  getTeacherMarksAssignmentsRoute,
  postPublishMarksAssignmentRoute,
  putTeacherMarksEntryRoute,
} from './modules/marks/routes';
import { registerLeaveRoutes } from './modules/leave/routes';
import { registerCalendarRoutes } from './modules/calendar/routes';
import { registerServicesRoutes } from './modules/services/routes';
import {
  getLinkedContactMarksExamsRoute,
  getTeacherDefinedExamsRoute,
  registerDefinedExamRoutes,
} from './modules/marks/defined-exam-routes';
import { getTeacherDashboardRoute } from './modules/teacher/routes';
import { ensureSeedDevRoster } from './modules/roster/seed-dev-roster';

const app = new Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>();

let started = false;
app.use('*', async (c, next) => {
  if (!started) {
    logStartup(String(c.env.ENVIRONMENT ?? 'dev'));
    if (String(c.env.ENVIRONMENT ?? 'dev') === 'dev' && String(c.env.SEED_DEV_ROSTER ?? '') === 'true') {
      try {
        await ensureSeedDevRoster(c.env.KV);
      } catch (err) {
        console.error('seed dev roster failed', err);
      }
    }
    started = true;
  }
  await next();
});

app.use('*', logger());
app.get('/v1/health', getHealth);

app.post(
  '/v1/auth/login',
  rateLimit({ windowSecs: 60 * 15, maxRequests: 5, keyPrefix: 'rl:login' }),
  postLogin,
);
app.post(
  '/v1/auth/forgot-password',
  rateLimit({ windowSecs: 60 * 60, maxRequests: 3, keyPrefix: 'rl:forgot' }),
  postForgotPassword,
);
app.post(
  '/v1/auth/reset-password',
  rateLimit({ windowSecs: 60 * 60, maxRequests: 3, keyPrefix: 'rl:reset' }),
  postResetPassword,
);
app.post('/v1/auth/logout', sessionAuth, postLogout);
app.get('/v1/me', sessionAuth, getMe);
app.post('/v1/mode', sessionAuth, postMode);

app.get('/v1/rbac/admin-only', sessionAuth, requireCapability('Admin'), getRbacAdminOnly);
app.post(
  '/v1/rbac/teacher-only',
  sessionAuth,
  requireCapability('Teacher'),
  requireMode('Teacher'),
  postRbacTeacherOnly,
);
app.get(
  '/v1/rbac/linked-contact-only',
  sessionAuth,
  requireCapability('LinkedContact'),
  requireMode('LinkedContact'),
  getRbacLinkedContactOnly,
);

const adminRoster = [
  sessionAuth,
  requireCapability('Admin'),
] as const;

app.get('/v1/admin/roster/teachers', ...adminRoster, listTeachersRoute);
app.post('/v1/admin/roster/teachers', ...adminRoster, createTeacherRoute);
app.patch('/v1/admin/roster/teachers/:teacherId', ...adminRoster, updateTeacherRoute);
app.post('/v1/admin/roster/teachers/:teacherId/deactivate', ...adminRoster, deactivateTeacherRoute);

app.get('/v1/admin/roster/admins', ...adminRoster, listAdminsRoute);
app.post('/v1/admin/roster/admins', ...adminRoster, createAdminRoute);
app.post('/v1/admin/roster/admins/:adminId/deactivate', ...adminRoster, deactivateAdminRoute);

app.get('/v1/admin/roster/linked-contacts', ...adminRoster, listLinkedContactsRoute);
app.post('/v1/admin/roster/linked-contacts', ...adminRoster, createLinkedContactRoute);
app.patch('/v1/admin/roster/linked-contacts/:linkedContactId', ...adminRoster, updateLinkedContactRoute);
app.post(
  '/v1/admin/roster/linked-contacts/:linkedContactId/deactivate',
  ...adminRoster,
  deactivateLinkedContactRoute,
);

app.get('/v1/admin/roster/students', ...adminRoster, listStudentsRoute);
app.get(
  '/v1/admin/roster/students/:studentId/profile',
  ...adminRoster,
  getAdminStudentProfileRoute,
);
app.post('/v1/admin/roster/students', ...adminRoster, createStudentRoute);
app.put(
  '/v1/admin/roster/students/:studentId/insights',
  ...adminRoster,
  putAdminStudentInsightsRoute,
);
app.post('/v1/admin/roster/students/:studentId/reassign-primary', ...adminRoster, reassignPrimaryRoute);

app.post('/v1/admin/roster/student-links', ...adminRoster, createStudentLinkRoute);
app.delete('/v1/admin/roster/student-links/:linkId', ...adminRoster, revokeStudentLinkRoute);
app.post('/v1/admin/roster/student-links/:linkId/revoke-primary', ...adminRoster, revokePrimaryGuardianRoute);

app.get('/v1/admin/roster/classes', ...adminRoster, listClassesRoute);
app.post('/v1/admin/roster/classes', ...adminRoster, createClassRoute);
app.post('/v1/admin/roster/classes/:classId/divisions', ...adminRoster, createDivisionRoute);

app.get('/v1/admin/roster/subjects', ...adminRoster, listSubjectsRoute);
app.post('/v1/admin/roster/subjects', ...adminRoster, createSubjectRoute);
app.patch('/v1/admin/roster/subjects/:subjectId', ...adminRoster, updateSubjectRoute);
app.delete('/v1/admin/roster/subjects/:subjectId', ...adminRoster, deleteSubjectRoute);

app.get('/v1/admin/roster/class-teachers', ...adminRoster, listClassTeachersRoute);
app.post('/v1/admin/roster/class-teachers', ...adminRoster, createClassTeacherRoute);

app.get('/v1/admin/roster/teaching-assignments', ...adminRoster, listTeachingAssignmentsRoute);
app.post('/v1/admin/roster/teaching-assignments', ...adminRoster, createTeachingAssignmentRoute);
app.delete(
  '/v1/admin/roster/teaching-assignments/:assignmentId',
  ...adminRoster,
  deleteTeachingAssignmentRoute,
);

app.get(
  '/v1/linked-contact/students/:studentId',
  sessionAuth,
  requireCapability('LinkedContact'),
  requireMode('LinkedContact'),
  getLinkedContactStudentRoute,
);

const linkedContactParent = [
  sessionAuth,
  requireCapability('LinkedContact'),
  requireMode('LinkedContact'),
] as const;

app.get('/v1/linked-contact/children', ...linkedContactParent, listLinkedContactChildrenRoute);
app.put('/v1/me/active-child', ...linkedContactParent, putActiveChildRoute);
app.get('/v1/linked-contact/dashboard', ...linkedContactParent, getLinkedContactDashboardRoute);
app.get('/v1/linked-contact/attendance', ...linkedContactParent, getLinkedContactAttendanceRoute);
app.get(
  '/v1/linked-contact/chat/targets',
  ...linkedContactParent,
  listLinkedContactChatTargetsRoute,
);

const teacherAttendance = [
  sessionAuth,
  requireCapability('Teacher'),
  requireMode('Teacher'),
] as const;

app.get('/v1/teacher/dashboard', ...teacherAttendance, getTeacherDashboardRoute);
app.get('/v1/teacher/attendance', ...teacherAttendance, getTeacherAttendanceRoute);
app.put('/v1/teacher/attendance', ...teacherAttendance, putTeacherAttendanceRoute);
app.patch('/v1/teacher/attendance/:studentId', ...teacherAttendance, patchTeacherAttendanceRoute);

app.get('/v1/admin/attendance/students/:studentId', ...adminRoster, getAdminStudentAttendanceHistoryRoute);
app.get('/v1/admin/attendance/divisions/:divisionId', ...adminRoster, getAdminDivisionAttendanceRangeRoute);
app.get('/v1/admin/attendance', ...adminRoster, getAdminAttendanceRoute);
app.post('/v1/admin/attendance/override', ...adminRoster, postAdminAttendanceOverrideRoute);

const chatAuth = [
  sessionAuth,
  requireCapability('Teacher', 'LinkedContact'),
] as const;

app.get('/v1/chat/threads', ...chatAuth, listChatThreadsRoute);
app.post('/v1/chat/threads', ...chatAuth, ensureChatThreadRoute);
app.get('/v1/chat/threads/:threadId', ...chatAuth, getChatThreadRoute);
app.get('/v1/chat/threads/:threadId/messages', ...chatAuth, listChatMessagesRoute);
app.post(
  '/v1/chat/threads/:threadId/messages',
  ...chatAuth,
  rateLimit({ windowSecs: 60, maxRequests: 30, keyPrefix: 'rl:chat_send' }),
  sendChatMessageRoute,
);

app.get('/v1/teacher/announcements', ...teacherAttendance, getTeacherAnnouncementsRoute);
app.get('/v1/teacher/announcements/inbox', ...teacherAttendance, getTeacherAnnouncementInboxRoute);
app.post(
  '/v1/teacher/announcements',
  ...teacherAttendance,
  rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:announce_create' }),
  postTeacherAnnouncementRoute,
);
app.get('/v1/admin/announcements', ...adminRoster, getAdminAnnouncementsRoute);
app.post(
  '/v1/admin/announcements',
  sessionAuth,
  requireAdminAnnounceCreate,
  rateLimit({ windowSecs: 60, maxRequests: 10, keyPrefix: 'rl:admin_announce_create' }),
  postAdminAnnouncementRoute,
);
app.get(
  '/v1/linked-contact/announcements',
  ...linkedContactParent,
  getLinkedContactAnnouncementsRoute,
);

app.get('/v1/teacher/defined-exams', ...teacherAttendance, getTeacherDefinedExamsRoute);
app.get('/v1/teacher/marks/assignments', ...teacherAttendance, getTeacherMarksAssignmentsRoute);
app.put(
  '/v1/teacher/marks/assignments/:assignmentId/entries/:studentId',
  ...teacherAttendance,
  putTeacherMarksEntryRoute,
);
app.post(
  '/v1/teacher/marks/assignments/:assignmentId/publish',
  ...teacherAttendance,
  postPublishMarksAssignmentRoute,
);
app.get('/v1/linked-contact/marks', ...linkedContactParent, getLinkedContactMarksRoute);
app.get(
  '/v1/linked-contact/marks/exams',
  ...linkedContactParent,
  getLinkedContactMarksExamsRoute,
);
app.get(
  '/v1/linked-contact/marks/:subjectId',
  ...linkedContactParent,
  getLinkedContactMarkDetailRoute,
);

registerLeaveRoutes(app);
registerCalendarRoutes(app);
registerServicesRoutes(app);
registerDefinedExamRoutes(app);

export default app;
