import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { appendAuditEvent } from '../auth/audit-store';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { afterResponse, notifyBusOffer, notifyBusPlace, notifyBusStatus } from '../push/notify';
import {
  activeEnrolment,
  addStop,
  adminRequestsView,
  adminRosterView,
  adminRoutesView,
  adminStudentBusView,
  answerOffer,
  assignStudent,
  createParentRequest,
  createRoute,
  decideRequest,
  endStudentTransport,
  getRoute,
  listActiveEnrolments,
  parentBusView,
  parentRouteOptions,
  removeRequestPlace,
  removeStop,
  routeView,
  updateRoute,
  updateStop,
} from './bus-store';
import { mapConfig } from './trip-store';

const FEATURE = 'bus';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

function err(code: string, message: string) {
  return { error: { code, message } };
}

async function readBody(c: Ctx): Promise<Record<string, unknown> | null> {
  try {
    const body = await c.req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Map a store failure to an HTTP error. */
function fail(c: Ctx, action: string, code: string, message?: string) {
  logFeatureError(c, FEATURE, action, code);
  switch (code) {
    case 'NOT_SET':
      return c.json(err('NOT_FOUND', 'Active child not set'), 404);
    case 'FROZEN':
      return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    case 'NOT_LINKED':
      return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
    // AC 5: the bus module does not exist for a child who is not on the bus.
    case 'NOT_ENROLLED':
      return c.json(err('NOT_FOUND', 'Not found'), 404);
    case 'NOT_FOUND':
      return c.json(err('NOT_FOUND', message ?? 'Not found'), 404);
    case 'OFFER_CHANGED':
      return c.json(err('OFFER_CHANGED', 'The school changed this stop. Look at it again before you answer.'), 409);
    case 'CONFLICT':
      return c.json(err('CONFLICT', message ?? 'Conflict'), 409);
    default:
      return c.json(err('UNPROCESSABLE', message ?? 'Invalid request'), 422);
  }
}

function invalidJson(c: Ctx, action: string) {
  logFeatureError(c, FEATURE, action, 'VALIDATION');
  return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
}

async function audit(c: Ctx, action: string, meta: Record<string, string>) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `bus.${action}`, meta });
}

// --- Admin ---

async function getRoutes(c: Ctx) {
  const data = await adminRoutesView(c.env.KV);
  logFeatureSuccess(c, FEATURE, 'admin_routes');
  return c.json({ data, map: mapConfig(c.env) });
}

async function postRoute(c: Ctx) {
  const body = await readBody(c);
  if (!body) return invalidJson(c, 'route_create');
  const result = await createRoute(c.env.KV, body);
  if (!result.ok) return fail(c, 'route_create', result.code, result.message);
  await audit(c, 'route_create', { route_id: result.route.id });
  logFeatureSuccess(c, FEATURE, 'route_create', { route_id: result.route.id });
  return c.json(routeView(result.route, 0), 201);
}

async function patchRoute(c: Ctx) {
  const body = await readBody(c);
  if (!body) return invalidJson(c, 'route_update');
  const routeId = c.req.param('routeId') ?? '';
  const before = await getRoute(c.env.KV, routeId);
  const result = await updateRoute(c.env.KV, routeId, body);
  if (!result.ok) return fail(c, 'route_update', result.code, result.message ?? 'Route not found');
  await audit(c, 'route_update', { route_id: routeId, fields: Object.keys(body).join(',') });
  logFeatureSuccess(c, FEATURE, 'route_update', { route_id: routeId });
  if (before) await afterResponse(c, notifyBusStatus(c.env, before, result.route));
  return c.json(routeView(result.route));
}

async function postStop(c: Ctx) {
  const body = await readBody(c);
  if (!body) return invalidJson(c, 'stop_create');
  const routeId = c.req.param('routeId') ?? '';
  const result = await addStop(c.env.KV, routeId, body);
  if (!result.ok) return fail(c, 'stop_create', result.code, result.message ?? 'Route not found');
  await audit(c, 'stop_create', { route_id: routeId, stop_id: result.stop.id });
  logFeatureSuccess(c, FEATURE, 'stop_create', { route_id: routeId });
  return c.json(routeView(result.route), 201);
}

async function patchStop(c: Ctx) {
  const body = await readBody(c);
  if (!body) return invalidJson(c, 'stop_update');
  const routeId = c.req.param('routeId') ?? '';
  const stopId = c.req.param('stopId') ?? '';
  const stopOf = (route: Awaited<ReturnType<typeof getRoute>>) => {
    const stop = route?.stops.find((s) => s.id === stopId);
    return stop && JSON.stringify([stop.pickup_time, stop.drop_time, stop.location ?? null]);
  };
  const before = stopOf(await getRoute(c.env.KV, routeId));
  const result = await updateStop(c.env.KV, routeId, stopId, body);
  if (!result.ok) return fail(c, 'stop_update', result.code, result.message ?? 'Route not found');
  await audit(c, 'stop_update', { route_id: routeId, stop_id: stopId });
  logFeatureSuccess(c, FEATURE, 'stop_update', { route_id: routeId });
  // Another time or place for a stop is news for the families who use it (F44).
  if (before !== stopOf(result.route)) {
    const riders = (await listActiveEnrolments(c.env.KV)).filter((e) => e.stop_id === stopId);
    await afterResponse(c, notifyBusPlace(c.env, riders.map((e) => e.student_id)));
  }
  return c.json(routeView(result.route));
}

async function deleteStop(c: Ctx) {
  const routeId = c.req.param('routeId') ?? '';
  const stopId = c.req.param('stopId') ?? '';
  const result = await removeStop(c.env.KV, routeId, stopId);
  if (!result.ok) return fail(c, 'stop_delete', result.code, result.message ?? 'Route not found');
  await audit(c, 'stop_delete', { route_id: routeId, stop_id: stopId });
  logFeatureSuccess(c, FEATURE, 'stop_delete', { route_id: routeId });
  return c.json(routeView(result.route));
}

async function getRoster(c: Ctx) {
  const routeId = c.req.query('route_id') || null;
  const data = await adminRosterView(c.env.KV, routeId);
  logFeatureSuccess(c, FEATURE, 'admin_roster');
  return c.json({ data });
}

async function getStudentBus(c: Ctx) {
  const data = await adminStudentBusView(c.env.KV, c.req.param('studentId') ?? '');
  logFeatureSuccess(c, FEATURE, 'admin_student');
  return c.json(data);
}

async function putStudentBus(c: Ctx) {
  const body = await readBody(c);
  if (!body) return invalidJson(c, 'assign');
  const studentId = c.req.param('studentId') ?? '';
  const before = await activeEnrolment(c.env.KV, studentId);
  const result = await assignStudent(c.env.KV, studentId, body, c.get('userId'));
  if (!result.ok) return fail(c, 'assign', result.code, result.message);
  await audit(c, 'assign', {
    student_id: studentId,
    route_id: result.enrolment.route_id,
    stop_id: result.enrolment.stop_id,
  });
  logFeatureSuccess(c, FEATURE, 'assign', { student_id: studentId });
  if (before && before.stop_id !== result.enrolment.stop_id) await afterResponse(c, notifyBusPlace(c.env, [studentId]));
  return c.json(await adminStudentBusView(c.env.KV, studentId));
}

async function postEndStudentBus(c: Ctx) {
  const body = (await readBody(c)) ?? {};
  const studentId = c.req.param('studentId') ?? '';
  const result = await endStudentTransport(c.env.KV, studentId, body.reason, c.get('userId'));
  if (!result.ok) return fail(c, 'end', result.code, result.message);
  await audit(c, 'end', { student_id: studentId });
  logFeatureSuccess(c, FEATURE, 'end', { student_id: studentId });
  return c.json(await adminStudentBusView(c.env.KV, studentId));
}

async function getRequests(c: Ctx) {
  const status = c.req.query('status') === 'all' ? 'all' : 'open';
  const data = await adminRequestsView(c.env.KV, status);
  logFeatureSuccess(c, FEATURE, 'admin_requests');
  return c.json({ data });
}

async function postDecision(c: Ctx) {
  const body = await readBody(c);
  if (!body) return invalidJson(c, 'decide');
  const requestId = c.req.param('requestId') ?? '';
  const result = await decideRequest(c.env.KV, requestId, body, c.get('userId'));
  if (!result.ok) return fail(c, 'decide', result.code, result.message ?? 'Request not found');
  await audit(c, 'decide', {
    request_id: requestId,
    student_id: result.request.student_id,
    status: result.request.status,
  });
  logFeatureSuccess(c, FEATURE, 'decide', { request_id: requestId, status: result.request.status });
  if (result.enrolment?.status === 'active') await afterResponse(c, notifyBusPlace(c.env, [result.request.student_id]));
  if (result.request.status === 'offered') await afterResponse(c, notifyBusOffer(c.env, result.request.student_id));
  return c.json({ id: result.request.id, status: result.request.status, superseded: result.superseded });
}

// --- Parent (LinkedContact) ---

function activeChild(c: Ctx): string | null {
  return c.get('session').activeStudentId ?? null;
}

async function getParentBus(c: Ctx) {
  const result = await parentBusView(c.env.KV, c.get('userId'), activeChild(c));
  if (!result.ok) return fail(c, 'parent_view', result.code, result.message);
  logFeatureSuccess(c, FEATURE, 'parent_view');
  return c.json({ ...result.data, map: mapConfig(c.env) });
}

async function getParentRoutes(c: Ctx) {
  const result = await parentRouteOptions(c.env.KV, c.get('userId'), activeChild(c));
  if (!result.ok) return fail(c, 'parent_routes', result.code, result.message);
  logFeatureSuccess(c, FEATURE, 'parent_routes');
  return c.json({ data: result.data });
}

async function postParentRequest(c: Ctx) {
  const body = await readBody(c);
  if (!body) return invalidJson(c, 'parent_request');
  const result = await createParentRequest(c.env.KV, c.get('userId'), activeChild(c), body);
  if (!result.ok) return fail(c, 'parent_request', result.code, result.message);
  if (!result.deduplicated) {
    await audit(c, 'request_create', {
      request_id: result.request.id,
      student_id: result.request.student_id,
      type: result.request.type,
    });
  }
  logFeatureSuccess(c, FEATURE, 'parent_request', {
    request_id: result.request.id,
    deduplicated: String(result.deduplicated),
  });
  return c.json(
    { id: result.request.id, type: result.request.type, status: result.request.status, deduplicated: result.deduplicated },
    result.deduplicated ? 200 : 201,
  );
}

const answerBody = z.object({ answer: z.enum(['accept', 'decline']), key: z.string().max(100) });

/** F60 — a guardian accepts or declines the stop, times and fee the school offers. */
async function postOfferAnswer(c: Ctx) {
  const body = answerBody.safeParse(await readBody(c));
  if (!body.success) return fail(c, 'offer_answer', 'UNPROCESSABLE');
  const result = await answerOffer(c.env.KV, c.get('userId'), activeChild(c), c.req.param('requestId') ?? '', body.data);
  if (!result.ok) return fail(c, 'offer_answer', result.code, 'message' in result ? result.message : undefined);
  const { id, student_id, status } = result.request;
  await audit(c, 'offer_answer', { request_id: id, student_id, status });
  logFeatureSuccess(c, FEATURE, 'offer_answer', { request_id: id, status });
  if (status === 'approved') await afterResponse(c, notifyBusPlace(c.env, [student_id]));
  return c.json({ id, status });
}

async function deleteRequestPlace(c: Ctx) {
  const result = await removeRequestPlace(c.env.KV, c.get('userId'), activeChild(c), c.req.param('requestId') ?? '');
  return result.ok ? c.json({ ok: true }) : fail(c, 'request_place', result.code);
}

export function registerBusRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;

  app.get('/v1/admin/bus/routes', ...admin, getRoutes);
  app.post('/v1/admin/bus/routes', ...admin, postRoute);
  app.patch('/v1/admin/bus/routes/:routeId', ...admin, patchRoute);
  app.post('/v1/admin/bus/routes/:routeId/stops', ...admin, postStop);
  app.patch('/v1/admin/bus/routes/:routeId/stops/:stopId', ...admin, patchStop);
  app.delete('/v1/admin/bus/routes/:routeId/stops/:stopId', ...admin, deleteStop);
  app.get('/v1/admin/bus/roster', ...admin, getRoster);
  app.get('/v1/admin/bus/students/:studentId', ...admin, getStudentBus);
  app.put('/v1/admin/bus/students/:studentId', ...admin, putStudentBus);
  app.post('/v1/admin/bus/students/:studentId/end', ...admin, postEndStudentBus);
  app.get('/v1/admin/bus/requests', ...admin, getRequests);
  app.post('/v1/admin/bus/requests/:requestId/decision', ...admin, postDecision);

  app.get('/v1/linked-contact/bus', ...parent, getParentBus);
  app.get('/v1/linked-contact/bus/routes', ...parent, getParentRoutes);
  app.post(
    '/v1/linked-contact/bus/requests',
    ...parent,
    postParentRequest,
  );
  app.post('/v1/linked-contact/bus/requests/:requestId/answer', ...parent, postOfferAnswer);
  app.delete('/v1/linked-contact/bus/requests/:requestId/place', ...parent, deleteRequestPlace);
}
