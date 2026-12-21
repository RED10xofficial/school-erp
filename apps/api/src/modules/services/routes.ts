import { type Context, type Hono } from 'hono';

import type { Env } from '../../env';
import { appendAuditEvent } from '../auth/audit-store';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import {
  createServiceOffer,
  listAdminServices,
  listLinkedContactServices,
  optInService,
  promoteServiceWaitlist,
  serviceSummary,
  updateServiceOffer,
} from './services-store';

const FEATURE = 'services';

function err(code: string, message: string) {
  return { error: { code, message } };
}

function pathId(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>, name: string): string {
  return c.req.param(name) ?? '';
}

export async function getAdminServicesRoute(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const page = await listAdminServices(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'admin_list');
  return c.json(page);
}

export async function postAdminServiceRoute(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  let body: {
    title?: string;
    description?: string;
    capacity?: number;
    status?: 'open' | 'closed';
    audience?: 'school' | 'classes';
    class_ids?: string[];
    fee_amount_paise?: number | null;
  };
  try {
    body = await c.req.json();
  } catch {
    logFeatureError(c, FEATURE, 'admin_create', 'VALIDATION');
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const result = await createServiceOffer(c.env.KV, {
    title: body.title ?? '',
    description: body.description ?? null,
    capacity: body.capacity ?? 0,
    status: body.status,
    audience: body.audience,
    class_ids: body.class_ids,
    fee_amount_paise: body.fee_amount_paise ?? null,
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_create', result.code);
    return c.json(err('UNPROCESSABLE', result.message), 422);
  }

  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'services.admin_create',
    meta: { service_id: result.offer.id },
  });
  logFeatureSuccess(c, FEATURE, 'admin_create', { service_id: result.offer.id });
  return c.json(serviceSummary(result.offer, { enrolled: 0, waitlist: 0 }), 201);
}

export async function patchAdminServiceRoute(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  let body: {
    title?: string;
    description?: string | null;
    capacity?: number;
    status?: 'open' | 'closed';
    audience?: 'school' | 'classes';
    class_ids?: string[];
    fee_amount_paise?: number | null;
  };
  try {
    body = await c.req.json();
  } catch {
    logFeatureError(c, FEATURE, 'admin_update', 'VALIDATION');
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const result = await updateServiceOffer(c.env.KV, pathId(c, 'serviceId'), body);
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_update', result.code);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Service not found'), 404);
    return c.json(err('UNPROCESSABLE', result.message ?? 'Invalid update'), 422);
  }

  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'services.admin_update',
    meta: { service_id: result.offer.id },
  });
  logFeatureSuccess(c, FEATURE, 'admin_update', { service_id: result.offer.id });
  return c.json(serviceSummary(result.offer));
}

export async function postAdminServiceWaitlistPromoteRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const result = await promoteServiceWaitlist(c.env.KV, pathId(c, 'serviceId'));
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'admin_promote', result.code);
    if (result.code === 'NOT_FOUND') {
      return c.json(err('NOT_FOUND', result.message ?? 'Not found'), 404);
    }
    return c.json(err('CONFLICT', result.message ?? 'No free seat'), 409);
  }
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'services.admin_promote',
    meta: {
      service_id: result.service_id,
      student_id: result.student_id,
    },
  });
  logFeatureSuccess(c, FEATURE, 'admin_promote', {
    service_id: result.service_id,
    student_id: result.student_id,
  });
  return c.json(result);
}

export async function getLinkedContactServicesRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const result = await listLinkedContactServices(
    c.env.KV,
    c.get('userId'),
    c.get('session').activeStudentId ?? null,
  );
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'parent_list', result.code);
    if (result.code === 'NOT_SET') return c.json(err('NOT_FOUND', 'Active child not set'), 404);
    if (result.code === 'FROZEN') return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Student not found'), 404);
    return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'parent_list');
  return c.json({ data: result.data });
}

export async function postLinkedContactServiceOptInRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>,
) {
  const result = await optInService(
    c.env.KV,
    c.get('userId'),
    c.get('session').activeStudentId ?? null,
    pathId(c, 'serviceId'),
  );
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'parent_opt_in', result.code);
    if (result.code === 'NOT_SET') return c.json(err('NOT_FOUND', 'Active child not set'), 404);
    if (result.code === 'FROZEN') return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Service not found'), 404);
    if (result.code === 'FORBIDDEN') return c.json(err('FORBIDDEN', result.message ?? 'Forbidden'), 403);
    if (result.code === 'CONFLICT') return c.json(err('CONFLICT', result.message ?? 'Conflict'), 409);
    return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'parent_opt_in', {
    service_id: result.service_id,
    student_id: result.student_id,
    outcome: result.outcome,
  });
  return c.json(
    {
      service_id: result.service_id,
      student_id: result.student_id,
      outcome: result.outcome,
      waitlist_position: result.waitlist_position,
    },
    201,
  );
}

export function registerServicesRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const linkedContact = [
    sessionAuth,
    requireCapability('LinkedContact'),
    requireMode('LinkedContact'),
  ] as const;
  const admin = [sessionAuth, requireCapability('Admin')] as const;

  app.get('/v1/admin/services', ...admin, getAdminServicesRoute);
  app.post('/v1/admin/services', ...admin, postAdminServiceRoute);
  app.patch('/v1/admin/services/:serviceId', ...admin, patchAdminServiceRoute);
  app.post(
    '/v1/admin/services/:serviceId/waitlist/promote',
    ...admin,
    postAdminServiceWaitlistPromoteRoute,
  );

  app.get('/v1/linked-contact/services', ...linkedContact, getLinkedContactServicesRoute);
  app.post(
    '/v1/linked-contact/services/:serviceId/opt-in',
    ...linkedContact,
    postLinkedContactServiceOptInRoute,
  );
}
