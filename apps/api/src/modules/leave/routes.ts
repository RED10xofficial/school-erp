import { type Context, type Hono } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import {
  findLinkedContactByUserId,
  hasLinkedStudentsForContact,
  linkedContactStudentView,
  selectableStudentIdsForContact,
} from '../roster/roster-store';
import {
  createLeaveApplication,
  decideLeaveApplication,
  deletePendingLeaveApplication,
  listAdminLeaveApplications,
  listLeaveApplicationsForStudent,
  listTeacherLeaveApplications,
  updatePendingLeaveApplication,
  type LeaveApplicationStatus,
} from './leave-store';

const FEATURE = 'leave';

function err(code: string, message: string) {
  return { error: { code, message } };
}

function pathId(c: Context<{ Bindings: Env; Variables: AuthVars }>, name: string): string {
  return c.req.param(name) ?? '';
}

function parseStatus(raw: string | undefined): LeaveApplicationStatus | 'all' {
  if (raw === 'approved' || raw === 'rejected' || raw === 'all') return raw;
  return 'pending';
}

export async function getLinkedContactLeaveApplicationsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const activeStudentId = c.get('session').activeStudentId ?? null;
  if (!activeStudentId) {
    const lc = await findLinkedContactByUserId(c.env.KV, c.get('userId'));
    if (lc) {
      const selectable = await selectableStudentIdsForContact(c.env.KV, lc.id);
      if (selectable.length === 0 && (await hasLinkedStudentsForContact(c.env.KV, lc.id))) {
        return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
      }
    }
    return c.json(err('NOT_FOUND', 'Active child not set'), 404);
  }

  const view = await linkedContactStudentView(c.env.KV, c.get('userId'), activeStudentId);
  if (!view.ok) {
    if (view.code === 'FROZEN') return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    if (view.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Student not found'), 404);
    return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
  }

  const page = await listLeaveApplicationsForStudent(c.env.KV, activeStudentId);
  return c.json({ data: page.data });
}

export async function postLinkedContactLeaveApplicationRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const activeStudentId = c.get('session').activeStudentId ?? null;
  if (!activeStudentId) {
    return c.json(err('NOT_FOUND', 'Active child not set'), 404);
  }

  let body: { start_date?: string; end_date?: string; reason?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const result = await createLeaveApplication(c.env.KV, {
    userId: c.get('userId'),
    studentId: activeStudentId,
    start_date: body.start_date?.trim() ?? '',
    end_date: body.end_date?.trim() ?? '',
    reason: body.reason ?? '',
  });

  if (!result.ok) {
    if (result.code === 'FROZEN') {
      logFeatureError(c, FEATURE, 'create', 'FROZEN');
      return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    }
    if (result.code === 'NOT_LINKED' || result.code === 'NOT_FOUND') {
      return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
    }
    if (result.code === 'OVERLAP') {
      logFeatureError(c, FEATURE, 'create', 'OVERLAP', { student_id: activeStudentId });
      return c.json(err('CONFLICT', 'Overlapping open leave application'), 409);
    }
    logFeatureError(c, FEATURE, 'create', result.code);
    return c.json(err('VALIDATION_ERROR', 'Invalid leave application'), 422);
  }

  logFeatureSuccess(c, FEATURE, 'create', {
    application_id: result.application.id,
    student_id: activeStudentId,
  });
  return c.json(result.application, 201);
}

export async function patchLinkedContactLeaveApplicationRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const activeStudentId = c.get('session').activeStudentId ?? null;
  if (!activeStudentId) {
    return c.json(err('NOT_FOUND', 'Active child not set'), 404);
  }

  let body: { start_date?: string; end_date?: string; reason?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const applicationId = pathId(c, 'applicationId');
  const result = await updatePendingLeaveApplication(c.env.KV, {
    userId: c.get('userId'),
    studentId: activeStudentId,
    applicationId,
    start_date: body.start_date?.trim() ?? '',
    end_date: body.end_date?.trim() ?? '',
    reason: body.reason ?? '',
  });

  if (!result.ok) {
    if (result.code === 'FROZEN') return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Application not found'), 404);
    if (result.code === 'NOT_PENDING') {
      return c.json(err('CONFLICT', 'Application is not pending'), 409);
    }
    if (result.code === 'NOT_LINKED' || result.code === 'FORBIDDEN') {
      return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
    }
    if (result.code === 'OVERLAP') {
      return c.json(err('CONFLICT', 'Overlapping open leave application'), 409);
    }
    return c.json(err('VALIDATION_ERROR', 'Invalid leave application'), 422);
  }

  logFeatureSuccess(c, FEATURE, 'update', { application_id: applicationId });
  return c.json(result.application);
}

export async function deleteLinkedContactLeaveApplicationRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const activeStudentId = c.get('session').activeStudentId ?? null;
  if (!activeStudentId) {
    return c.json(err('NOT_FOUND', 'Active child not set'), 404);
  }

  const applicationId = pathId(c, 'applicationId');
  const result = await deletePendingLeaveApplication(c.env.KV, {
    userId: c.get('userId'),
    studentId: activeStudentId,
    applicationId,
  });

  if (!result.ok) {
    if (result.code === 'FROZEN') return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Application not found'), 404);
    if (result.code === 'NOT_PENDING') {
      return c.json(err('CONFLICT', 'Application is not pending'), 409);
    }
    if (result.code === 'NOT_LINKED' || result.code === 'FORBIDDEN') {
      return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
    }
    return c.json(err('VALIDATION_ERROR', 'Delete failed'), 422);
  }

  logFeatureSuccess(c, FEATURE, 'delete', { application_id: applicationId });
  return c.body(null, 204);
}

export async function getTeacherLeaveApplicationsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const status = parseStatus(c.req.query('status')?.trim());
  const result = await listTeacherLeaveApplications(c.env.KV, c.get('userId'), status);
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'list_teacher', result.code);
    return c.json(err('FORBIDDEN', 'ClassTeacher not assigned for this class'), 403);
  }
  return c.json({ data: result.data });
}

export async function postTeacherLeaveDecisionRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  let body: { decision?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const decision = body.decision?.trim();
  if (decision !== 'approve' && decision !== 'reject') {
    return c.json(err('VALIDATION_ERROR', 'decision must be approve or reject'), 400);
  }

  const applicationId = pathId(c, 'applicationId');
  const result = await decideLeaveApplication(c.env.KV, {
    applicationId,
    userId: c.get('userId'),
    decision,
    role: 'class_teacher',
  });

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Application not found'), 404);
    if (result.code === 'NOT_PENDING') {
      return c.json(err('CONFLICT', 'Application is not pending'), 409);
    }
    if (result.code === 'FORBIDDEN' || result.code === 'NO_CLASS_TEACHER' || result.code === 'NOT_TEACHER') {
      return c.json(err('FORBIDDEN', 'Not ClassTeacher for this student'), 403);
    }
    return c.json(err('VALIDATION_ERROR', 'Decision failed'), 422);
  }

  logFeatureSuccess(c, FEATURE, 'decide_teacher', {
    application_id: applicationId,
    decision,
  });
  return c.json({
    application: result.application,
    attendance_corrections: result.attendance_corrections,
  });
}

export async function getAdminLeaveApplicationsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const status = parseStatus(c.req.query('status')?.trim());
  const result = await listAdminLeaveApplications(c.env.KV, status);
  return c.json({ data: result.data });
}

export async function postAdminLeaveDecisionRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  let body: { decision?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const decision = body.decision?.trim();
  if (decision !== 'approve' && decision !== 'reject') {
    return c.json(err('VALIDATION_ERROR', 'decision must be approve or reject'), 400);
  }

  const applicationId = pathId(c, 'applicationId');
  const result = await decideLeaveApplication(c.env.KV, {
    applicationId,
    userId: c.get('userId'),
    decision,
    role: 'admin',
  });

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Application not found'), 404);
    if (result.code === 'NOT_PENDING') {
      return c.json(err('CONFLICT', 'Application is not pending'), 409);
    }
    return c.json(err('VALIDATION_ERROR', 'Decision failed'), 422);
  }

  logFeatureSuccess(c, FEATURE, 'decide_admin', {
    application_id: applicationId,
    decision,
  });
  return c.json({
    application: result.application,
    attendance_corrections: result.attendance_corrections,
  });
}

export function registerLeaveRoutes(
  app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const linkedContact = [
    sessionAuth,
    requireCapability('LinkedContact'),
    requireMode('LinkedContact'),
  ] as const;
  const teacher = [
    sessionAuth,
    requireCapability('Teacher'),
    requireMode('Teacher'),
  ] as const;
  const admin = [sessionAuth, requireCapability('Admin')] as const;

  app.get(
    '/v1/linked-contact/leave-applications',
    ...linkedContact,
    getLinkedContactLeaveApplicationsRoute,
  );
  app.post(
    '/v1/linked-contact/leave-applications',
    ...linkedContact,
    postLinkedContactLeaveApplicationRoute,
  );
  app.patch(
    '/v1/linked-contact/leave-applications/:applicationId',
    ...linkedContact,
    patchLinkedContactLeaveApplicationRoute,
  );
  app.delete(
    '/v1/linked-contact/leave-applications/:applicationId',
    ...linkedContact,
    deleteLinkedContactLeaveApplicationRoute,
  );
  app.get('/v1/teacher/leave-applications', ...teacher, getTeacherLeaveApplicationsRoute);
  app.post(
    '/v1/teacher/leave-applications/:applicationId/decision',
    ...teacher,
    postTeacherLeaveDecisionRoute,
  );
  app.get('/v1/admin/leave-applications', ...admin, getAdminLeaveApplicationsRoute);
  app.post(
    '/v1/admin/leave-applications/:applicationId/decision',
    ...admin,
    postAdminLeaveDecisionRoute,
  );
}
