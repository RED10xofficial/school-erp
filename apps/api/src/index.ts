import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { logger, logJson, logStartup, type LogVars } from './middleware/logger';
import { withRequestCache } from './middleware/kv-request-cache';
import { ensureSeedUsers } from './modules/auth/user-store';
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
  getTeacherHandoverRoute,
  handOverTeacherRoute,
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
  resetLinkedContactPasswordRoute,
  resetTeacherPasswordRoute,
  revokePrimaryGuardianRoute,
  revokeStudentLinkRoute,
  updateStudentLinkFlagsRoute,
  updateLinkedContactRoute,
  updateTeacherRoute,
  updateSubjectRoute,
} from './modules/roster/routes';
import { registerImportRoutes } from './modules/roster/import-routes';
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
  getAdminLowAttendanceRoute,
  getLinkedContactLowAttendanceRoute,
  getTeacherLowAttendanceRoute,
  putAdminLowAttendanceRoute,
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
  getFeeOverduePreviewRoute,
  postAdminAnnouncementRoute,
  requireAdminAnnounceCreate,
} from './modules/announcements/admin-announce-routes';
import { registerAnnounceReaderRoutes } from './modules/announcements/reader-routes';
import { registerCustomGroupRoutes } from './modules/announcements/custom-group-routes';
import {
  getLinkedContactAnnouncementsRoute,
  getTeacherAnnouncementInboxRoute,
  getTeacherAnnouncementsRoute,
  postTeacherAnnouncementRoute,
} from './modules/announcements/routes';
import {
  getLinkedContactMarkDetailRoute,
  getLinkedContactMarksRoute,
  getMarksSheetRoute,
  getTeacherMarksAssignmentsRoute,
  getTeacherMarksClassOverviewRoute,
  getTeacherMarksEntriesRoute,
  postMarksSheetCheckRoute,
  postPublishMarksAssignmentRoute,
  putMarksSheetRoute,
  putTeacherMarksEntryRoute,
} from './modules/marks/routes';
import { registerLeaveRoutes } from './modules/leave/routes';
import { registerCalendarRoutes } from './modules/calendar/routes';
import { registerServicesRoutes } from './modules/services/routes';
import { registerFeesRoutes } from './modules/fees/routes';
import { registerBusFleetRoutes } from './modules/bus/fleet-routes';
import { tidyFleet } from './modules/bus/fleet-store';
import { registerBusRoutes } from './modules/bus/routes';
import { registerBusTripRoutes } from './modules/bus/trip-routes';
import { registerAiRoutes } from './modules/ai/routes';
import { registerTeacherAiRoutes } from './modules/ai/teacher-routes';
import { registerConsentRoutes } from './modules/consent/routes';
import { registerTimetableRoutes } from './modules/timetable/routes';
import { registerMeetingRoutes } from './modules/meetings/routes';
import { registerExamRoutes } from './modules/exams/routes';
import { registerChildHealthRoutes } from './modules/child-health/routes';
import { registerStaffLeaveRoutes } from './modules/staff-leave/routes';
import { registerCertificateRoutes } from './modules/certificates/routes';
import { registerSchoolYearRoutes } from './modules/school-year/routes';
import { registerPickupRoutes } from './modules/pickup/routes';
import { sweepFiles } from './modules/files/file-store';
import { registerFileRoutes } from './modules/files/routes';
import { registerDiaryRoutes } from './modules/diary/routes';
import { registerDocumentRoutes } from './modules/documents/routes';
import { registerHomeworkRoutes } from './modules/homework/routes';
import { registerInboxRoutes } from './modules/inbox/routes';
import { registerPushRoutes } from './modules/push/routes';
import { remindFamilies, remindToBring, sendWaitingAlerts } from './modules/push/notify';
import { registerSafetyRoutes } from './modules/safety/routes';
import { registerEmergencyRoutes } from './modules/emergency/routes';
import { continueEmergencies } from './modules/emergency/emergency-send';
import { runDueErasures } from './modules/data-requests/erasure';
import { registerJoinRoutes } from './modules/join/routes';
import { registerDataRequestRoutes } from './modules/data-requests/routes';
import { OpBudget } from './modules/retention/expire';
import { runRetentionCleanup } from './modules/retention/cleanup';
import { registerRetentionRoutes } from './modules/retention/routes';
import { registerCopilotRoutes } from './modules/ai/copilot-routes';
import {
  getLinkedContactMarksExamsRoute,
  getTeacherDefinedExamsRoute,
  registerDefinedExamRoutes,
} from './modules/marks/defined-exam-routes';
import { getTeacherDashboardRoute } from './modules/teacher/routes';
import { ensureSeedDevRoster } from './modules/roster/seed-dev-roster';

const app = new Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>();

function isDevEnv(env: Env): boolean {
  return String(env.ENVIRONMENT ?? 'dev') === 'dev';
}

let started = false;
/** KV namespaces that already have the dev demo accounts (one check per namespace, not per request). */
const seededKv = new WeakSet<object>();

app.use('*', async (c, next) => {
  const rawKv = c.env.KV;
  // Fresh env object per request: the read cache must never outlive the request.
  c.env = { ...c.env, KV: withRequestCache(rawKv) };

  if (!started) {
    logStartup(String(c.env.ENVIRONMENT ?? 'dev'));
    started = true;
    if (isDevEnv(c.env) && String(c.env.SEED_DEV_ROSTER ?? '') === 'true') {
      try {
        await ensureSeedDevRoster(c.env.KV);
      } catch (err) {
        logJson('ERROR', 'seed dev roster failed', { error: err instanceof Error ? err.message : String(err) });
      }
    }
  }
  // Demo accounts share a published password, so they exist only in local dev.
  // Health probes must not depend on KV, so they skip seeding.
  if (isDevEnv(c.env) && c.req.path !== '/v1/health' && !seededKv.has(rawKv)) {
    await ensureSeedUsers(c.env.KV);
    seededKv.add(rawKv);
  }
  await next();
});

app.use(
  '*',
  secureHeaders({
    // JSON API: nothing should ever be framed, sniffed or cached by intermediaries.
    xFrameOptions: 'DENY',
    referrerPolicy: 'no-referrer',
    strictTransportSecurity: 'max-age=63072000; includeSubDomains',
  }),
);
app.use('/v1/*', async (c, next) => {
  await next();
  // Responses carry children's personal data; keep them out of shared caches.
  if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store');
});
app.use('*', logger());

app.onError((err, c) => {
  logJson('ERROR', 'unhandled error', {
    route: `${c.req.method} ${c.req.path}`,
    error: err instanceof Error ? err.message : String(err),
  });
  // Never echo internals (stack, KV keys) to the client.
  return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } }, 500);
});
app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }, 404));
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
app.post('/v1/admin/roster/teachers/:teacherId/reset-password', ...adminRoster, resetTeacherPasswordRoute);
app.get('/v1/admin/roster/teachers/:teacherId/handover', ...adminRoster, getTeacherHandoverRoute);
app.post('/v1/admin/roster/teachers/:teacherId/handover', ...adminRoster, handOverTeacherRoute);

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
app.post(
  '/v1/admin/roster/linked-contacts/:linkedContactId/reset-password',
  ...adminRoster,
  resetLinkedContactPasswordRoute,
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
app.patch('/v1/admin/roster/student-links/:linkId', ...adminRoster, updateStudentLinkFlagsRoute);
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
app.get('/v1/linked-contact/attendance/low', ...linkedContactParent, getLinkedContactLowAttendanceRoute);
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
app.get('/v1/teacher/attendance/low', ...teacherAttendance, getTeacherLowAttendanceRoute);
app.put('/v1/teacher/attendance', ...teacherAttendance, putTeacherAttendanceRoute);
app.patch('/v1/teacher/attendance/:studentId', ...teacherAttendance, patchTeacherAttendanceRoute);

app.get('/v1/admin/attendance/students/:studentId', ...adminRoster, getAdminStudentAttendanceHistoryRoute);
app.get('/v1/admin/attendance/divisions/:divisionId', ...adminRoster, getAdminDivisionAttendanceRangeRoute);
app.get('/v1/admin/attendance', ...adminRoster, getAdminAttendanceRoute);
app.get('/v1/admin/attendance/low', ...adminRoster, getAdminLowAttendanceRoute);
app.put('/v1/admin/attendance/low', ...adminRoster, putAdminLowAttendanceRoute);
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
app.get(
  '/v1/admin/announcements/segments/fee-overdue/preview',
  ...adminRoster,
  getFeeOverduePreviewRoute,
);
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
app.get(
  '/v1/teacher/marks/class-overview',
  ...teacherAttendance,
  getTeacherMarksClassOverviewRoute,
);
app.get(
  '/v1/teacher/marks/assignments/:assignmentId/entries',
  ...teacherAttendance,
  getTeacherMarksEntriesRoute,
);
app.put(
  '/v1/teacher/marks/assignments/:assignmentId/entries/:studentId',
  ...teacherAttendance,
  putTeacherMarksEntryRoute,
);
app.get('/v1/teacher/marks/assignments/:assignmentId/sheet', ...teacherAttendance, getMarksSheetRoute);
app.post('/v1/teacher/marks/assignments/:assignmentId/sheet/check', ...teacherAttendance, postMarksSheetCheckRoute);
app.put('/v1/teacher/marks/assignments/:assignmentId/sheet', ...teacherAttendance, putMarksSheetRoute);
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

registerCustomGroupRoutes(app);
registerAnnounceReaderRoutes(app);
registerImportRoutes(app);
registerLeaveRoutes(app);
registerCalendarRoutes(app);
registerServicesRoutes(app);
registerFeesRoutes(app);
registerBusRoutes(app);
registerBusTripRoutes(app);
registerBusFleetRoutes(app);
registerAiRoutes(app);
registerTeacherAiRoutes(app);
registerConsentRoutes(app);
registerRetentionRoutes(app);
registerDataRequestRoutes(app);
registerJoinRoutes(app);
registerPushRoutes(app);
registerInboxRoutes(app);
registerEmergencyRoutes(app);
registerSafetyRoutes(app);
registerHomeworkRoutes(app);
registerDiaryRoutes(app);
registerDocumentRoutes(app);
registerFileRoutes(app);
registerTimetableRoutes(app);
registerMeetingRoutes(app);
registerPickupRoutes(app);
registerCertificateRoutes(app);
registerSchoolYearRoutes(app);
registerChildHealthRoutes(app);
registerStaffLeaveRoutes(app);
registerExamRoutes(app);
registerCopilotRoutes(app);
registerDefinedExamRoutes(app);

/** Must be the same as in wrangler.jsonc. */
const EVERY_MINUTE = '* * * * *';
/** Beside the 800 of the other nightly work, below the KV limit of about 1,000 for one run. */
const FILE_OPS = 150;

/**
 * Cron triggers (wrangler.jsonc). Every minute: alerts still to be sent (F45, F55, F58). At night: F31 planned
 * erasures, then the F29 clean-up with what is left.
 */
async function scheduled(event: ScheduledController, env: Env): Promise<void> {
  if (event.cron === EVERY_MINUTE) {
    // One of them in a run, as they share the KV limit.
    if (!(await continueEmergencies(env)) && !(await remindToBring(env)) && !(await remindFamilies(env))) {
      await sendWaitingAlerts(env);
    }
    return;
  }
  const now = new Date();
  await tidyFleet(env.KV);
  const left = await runDueErasures(env, now);
  await runRetentionCleanup(env, now, left);
  // Last, with operations of its own: files of what was deleted just now go in the same run.
  await sweepFiles(env, now, new OpBudget(FILE_OPS));
}

export default Object.assign(app, { scheduled });
