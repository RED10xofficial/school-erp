import { type Context, type Hono, type Next } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { saveBusStops } from '../push/device-store';
import { afterResponse, notifyTrip } from '../push/notify';
import { locationBody, type BusRoute } from './bus-store';
import {
  adminLiveView,
  createDriverLink,
  driverView,
  endTrip,
  markReached,
  parentLiveView,
  recordPosition,
  removeDriverLink,
  reportTrip,
  routeForDriver,
  startTrip,
  type BusTrip,
  type TripAlert,
} from './trip-store';

const FEATURE = 'bus_trip';

type Vars = AuthVars & LogVars & { busRoute: BusRoute };
type Ctx = Context<{ Bindings: Env; Variables: Vars }>;

const startBody = z.object({ direction: z.enum(['morning', 'afternoon']) });
const positionBody = locationBody.extend({ accuracy: z.number().min(0).max(100_000).nullable().default(null) });
const reachedBody = z.object({ stop_id: z.string().max(60) });
const reportBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('late'), minutes: z.number().int().min(5).max(120) }),
  z.object({ kind: z.literal('breakdown') }),
  z.object({ kind: z.literal('route_changed'), skipped: z.array(z.string().max(60)).max(100) }),
  z.object({ kind: z.literal('normal') }),
]);
const nearBody = z.object({ stops: z.union([z.literal(2), z.literal(3)]) });

const ERRORS = {
  NOT_SET: [404, 'NOT_FOUND', 'Active child not set'],
  NOT_FOUND: [404, 'NOT_FOUND', 'Not found'],
  NOT_ENROLLED: [404, 'NOT_FOUND', 'Not found'],
  FROZEN: [403, 'FORBIDDEN', 'Student access is frozen'],
  NOT_LINKED: [403, 'FORBIDDEN', 'Not linked to this student'],
  NO_TRIP: [409, 'NO_TRIP', 'No trip is running'],
  NO_STOPS: [409, 'NO_STOPS', 'This route has no stops'],
  LINK: [401, 'LINK', 'This link does not work any more'],
  VALIDATION: [422, 'VALIDATION_ERROR', 'Invalid request'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof ERRORS) {
  const [status, name, message] = ERRORS[code];
  logFeatureError(c, FEATURE, action, code);
  return c.json({ error: { code: name, message } }, status);
}

const read = async <T extends z.ZodTypeAny>(c: Ctx, schema: T): Promise<z.infer<T> | null> => {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
};

// --- Driver: no account, only the route's private link ---

async function driverAuth(c: Ctx, next: Next) {
  const route = await routeForDriver(c.env.KV, c.req.header('X-Driver-Key'));
  if (!route) return fail(c, 'driver', 'LINK');
  c.set('busRoute', route);
  await next();
}

async function getDriver(c: Ctx) {
  return c.json(await driverView(c.env.KV, c.get('busRoute')));
}

async function answer(
  c: Ctx,
  action: string,
  result: { trip: BusTrip; alerts: TripAlert[] } | { error: 'NO_TRIP' | 'NOT_FOUND' | 'NO_STOPS' },
) {
  if ('error' in result) return fail(c, action, result.error);
  const route = c.get('busRoute');
  logFeatureSuccess(c, FEATURE, action, { route_id: route.id });
  await afterResponse(c, notifyTrip(c.env, result.alerts));
  return c.json(await driverView(c.env.KV, route));
}

async function postStart(c: Ctx) {
  const body = await read(c, startBody);
  if (!body) return fail(c, 'start', 'VALIDATION');
  return answer(c, 'start', await startTrip(c.env.KV, c.get('busRoute').id, body.direction));
}

async function postPosition(c: Ctx) {
  const body = await read(c, positionBody);
  if (!body) return fail(c, 'position', 'VALIDATION');
  return answer(c, 'position', await recordPosition(c.env.KV, c.get('busRoute').id, body));
}

async function postReached(c: Ctx) {
  const body = await read(c, reachedBody);
  if (!body) return fail(c, 'reached', 'VALIDATION');
  return answer(c, 'reached', await markReached(c.env.KV, c.get('busRoute').id, body.stop_id));
}

async function postReport(c: Ctx) {
  const body = await read(c, reportBody);
  if (!body) return fail(c, 'report', 'VALIDATION');
  return answer(c, 'report', await reportTrip(c.env.KV, c.get('busRoute').id, body));
}

async function postEnd(c: Ctx) {
  return answer(c, 'end', await endTrip(c.env.KV, c.get('busRoute').id));
}

// --- Office ---

const audit = (c: Ctx, action: string, routeId: string) =>
  appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `bus.${action}`, meta: { route_id: routeId } });

async function getLive(c: Ctx) {
  return c.json(await adminLiveView(c.env));
}

async function postDriverLink(c: Ctx) {
  const routeId = c.req.param('routeId') ?? '';
  const key = await createDriverLink(c.env.KV, routeId);
  if (!key) return fail(c, 'driver_link', 'NOT_FOUND');
  await audit(c, 'driver_link_create', routeId);
  logFeatureSuccess(c, FEATURE, 'driver_link', { route_id: routeId });
  return c.json({ key }, 201);
}

async function deleteDriverLink(c: Ctx) {
  const routeId = c.req.param('routeId') ?? '';
  if (!(await removeDriverLink(c.env.KV, routeId))) return fail(c, 'driver_link', 'NOT_FOUND');
  await audit(c, 'driver_link_remove', routeId);
  return c.json({ ok: true });
}

async function postAdminEnd(c: Ctx) {
  const routeId = c.req.param('routeId') ?? '';
  const result = await endTrip(c.env.KV, routeId);
  if ('error' in result) return fail(c, 'admin_end', result.error);
  await audit(c, 'trip_end', routeId);
  return c.json({ ok: true });
}

// --- Parent ---

async function getParentLive(c: Ctx) {
  const result = await parentLiveView(c.env, c.get('userId'), c.get('session').activeStudentId ?? null);
  return result.ok ? c.json(result.data as object) : fail(c, 'parent_live', result.code);
}

async function putNear(c: Ctx) {
  const body = await read(c, nearBody);
  if (!body) return fail(c, 'near', 'VALIDATION');
  await saveBusStops(c.env.KV, c.get('userId'), body.stops);
  return c.json({ near_stops: body.stops });
}

export function registerBusTripRoutes(base: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const app = base as unknown as Hono<{ Bindings: Env; Variables: Vars }>;
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;

  app.get('/v1/driver/bus', driverAuth, getDriver);
  app.post('/v1/driver/bus/start', driverAuth, postStart);
  app.post('/v1/driver/bus/position', driverAuth, postPosition);
  app.post('/v1/driver/bus/reached', driverAuth, postReached);
  app.post('/v1/driver/bus/report', driverAuth, postReport);
  app.post('/v1/driver/bus/end', driverAuth, postEnd);

  app.get('/v1/admin/bus/live', ...admin, getLive);
  app.post('/v1/admin/bus/routes/:routeId/driver-link', ...admin, postDriverLink);
  app.delete('/v1/admin/bus/routes/:routeId/driver-link', ...admin, deleteDriverLink);
  app.post('/v1/admin/bus/routes/:routeId/end-trip', ...admin, postAdminEnd);

  app.get('/v1/linked-contact/bus/live', ...parent, getParentLive);
  app.put('/v1/linked-contact/bus/near', ...parent, putNear);
}
