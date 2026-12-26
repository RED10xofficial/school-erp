import { type Context, type Hono, type Next } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { addDays } from '../../lib/dated-keys';
import { appendAuditEvent } from '../auth/audit-store';
import { todayIst } from '../fees/fees-store';
import { saveBusStops } from '../push/device-store';
import { afterResponse, notifyTrip } from '../push/notify';
import {
  cancelSos,
  DIRECTIONS,
  handleMissed,
  handleSos,
  raiseSos,
  RIDE_DAYS,
  saveOfficePhone,
} from './boarding-store';
import { getRoute, locationBody, type BusRoute } from './bus-store';
import { createDriverLink, driverAccess, removeDriverLink, type DriverAccess } from './driver-link';
import { askLeave, cancelLeave, daysBody, fleetAlerts, getFleet, leavesOfRoute } from './fleet-store';
import {
  adminLiveView,
  boardingOfDay,
  driverView,
  endTrip,
  lastPosition,
  markReached,
  officeAlertsView,
  parentLiveView,
  recordPosition,
  reportTrip,
  sendList,
  startTrip,
  type BusTrip,
  type Tap,
  type TripAlert,
} from './trip-store';

const FEATURE = 'bus_trip';

type Vars = AuthVars & LogVars & { busRoute: BusRoute; driver: DriverAccess };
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
const listBody = z.object({ place: z.string().max(60), ticked: z.array(z.string().max(60)).max(300) });
const endBody = z.object({ all_off: z.boolean().default(false) });
const sosBody = z.object({ position: locationBody.nullable().default(null) });
const phoneBody = z.object({ phone: z.string().trim().regex(/^(\+?[0-9][0-9 -]{4,18}[0-9])?$/) });
const dayBody = z.object({ route_id: z.string().max(60), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const handledBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('sos'), route_id: z.string().max(60), at: z.string().max(40) }),
  z.object({
    kind: z.literal('missed'),
    route_id: z.string().max(60),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    direction: z.enum(DIRECTIONS),
    student_id: z.string().max(60),
  }),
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
  CHILDREN_ON_BUS: [409, 'CHILDREN_ON_BUS', 'Children are still marked as on the bus'],
  /** F60 — it is another driver's day. */
  RESTING: [409, 'RESTING', 'Another driver drives today'],
  BAD_DAYS: [422, 'BAD_DAYS', 'Choose days from today on'],
  TOO_MANY: [409, 'TOO_MANY', 'Too many requests are waiting'],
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
  const driver = await driverAccess(c.env.KV, c.req.header('X-Driver-Key'));
  if (!driver) return fail(c, 'driver', 'LINK');
  c.set('driver', driver);
  c.set('busRoute', driver.route);
  await next();
}

/** F60 — children and trips are only for whoever drives today. */
async function drivesToday(c: Ctx, next: Next) {
  if (c.get('driver').access !== 'drive') return fail(c, 'driver', 'RESTING');
  await next();
}

/** F60 — for what was tapped without internet and is sent now. */
const tapHeader = z.object({ seconds_ago: z.coerce.number().min(0).max(12 * 60 * 60), trip: z.string().min(1).max(40) });
function tapOf(c: Ctx): Tap | null {
  const parsed = tapHeader.safeParse({ seconds_ago: c.req.header('X-Tapped-Ago'), trip: c.req.header('X-Trip') });
  return parsed.success ? parsed.data : null;
}

async function view(c: Ctx) {
  const { route, access, relief, days } = c.get('driver');
  const kv = c.env.KV;
  const [bus, fleet] = await Promise.all([driverView(kv, route), getFleet(kv)]);
  return {
    ...bus,
    ...(access === 'drive' ? {} : { trip: null, sos: null }),
    access,
    relief,
    relief_days: days,
    // Leave belongs to the route's own driver.
    leaves: relief ? null : leavesOfRoute(fleet, route.id),
  };
}

const getDriver = async (c: Ctx) => c.json(await view(c));

async function postLeave(c: Ctx) {
  const body = await read(c, daysBody);
  if (!body || c.get('driver').relief) return fail(c, 'leave', 'VALIDATION');
  const route = c.get('busRoute');
  const result = await askLeave(c.env.KV, route.id, body);
  if (!result.ok) return fail(c, 'leave', result.code === 'TOO_MANY' ? 'TOO_MANY' : 'BAD_DAYS');
  if (result.value.is_new) {
    const meta = { route_id: route.id, leave_id: result.value.leave.id };
    await appendAuditEvent(c.env.KV, { actorUserId: 'driver', action: 'bus.driver_leave_ask', meta });
  }
  return c.json(await view(c));
}

async function deleteLeave(c: Ctx) {
  if (c.get('driver').relief) return fail(c, 'leave', 'NOT_FOUND');
  const result = await cancelLeave(c.env.KV, c.get('busRoute').id, c.req.param('leaveId') ?? '');
  return result.ok ? c.json(await view(c)) : fail(c, 'leave', 'NOT_FOUND');
}

async function answer(
  c: Ctx,
  action: string,
  result: { trip: BusTrip; alerts: TripAlert[] } | { error: 'NO_TRIP' | 'NOT_FOUND' | 'NO_STOPS' | 'CHILDREN_ON_BUS' },
) {
  if ('error' in result) return fail(c, action, result.error);
  const route = c.get('busRoute');
  logFeatureSuccess(c, FEATURE, action, { route_id: route.id });
  await afterResponse(c, notifyTrip(c.env, result.alerts));
  return c.json(await view(c));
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
  return answer(c, 'reached', await markReached(c.env.KV, c.get('busRoute').id, body.stop_id, tapOf(c)));
}

async function postReport(c: Ctx) {
  const body = await read(c, reportBody);
  if (!body) return fail(c, 'report', 'VALIDATION');
  return answer(c, 'report', await reportTrip(c.env.KV, c.get('busRoute').id, body, tapOf(c)));
}

async function postEnd(c: Ctx) {
  const body = await read(c, endBody);
  return answer(c, 'end', await endTrip(c.env.KV, c.get('busRoute').id, body?.all_off ? 'all_off' : null, tapOf(c)));
}

async function postList(c: Ctx) {
  const body = await read(c, listBody);
  if (!body) return fail(c, 'list', 'VALIDATION');
  return answer(c, 'list', await sendList(c.env.KV, c.get('busRoute').id, body.place, body.ticked, tapOf(c)));
}

/** Also without a trip: help may be needed before the start or after the end. */
async function postSos(c: Ctx) {
  // A place that makes no sense is no reason to refuse a call for help.
  const position = (await read(c, sosBody))?.position ?? null;
  const kv = c.env.KV;
  const route = c.get('busRoute');
  const { isNew } = await raiseSos(kv, route.id, position ?? (await lastPosition(kv, route.id)));
  logFeatureSuccess(c, FEATURE, 'sos', { route_id: route.id });
  if (isNew) await appendAuditEvent(kv, { actorUserId: 'driver', action: 'bus.sos', meta: { route_id: route.id } });
  return c.json(await view(c));
}

async function postSosCancel(c: Ctx) {
  const kv = c.env.KV;
  const route = c.get('busRoute');
  if (await cancelSos(kv, route.id)) {
    await appendAuditEvent(kv, { actorUserId: 'driver', action: 'bus.sos_cancel', meta: { route_id: route.id } });
  }
  return c.json(await view(c));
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
  const result = await endTrip(c.env.KV, routeId, 'force');
  if ('error' in result) return fail(c, 'admin_end', result.error);
  await audit(c, 'trip_end', routeId);
  return c.json({ ok: true });
}

async function getOfficeAlerts(c: Ctx) {
  const [bus, fleet] = await Promise.all([officeAlertsView(c.env.KV), fleetAlerts(c.env.KV)]);
  return c.json({ ...bus, fleet });
}

async function postHandled(c: Ctx) {
  const body = await read(c, handledBody);
  if (!body) return fail(c, 'handled', 'VALIDATION');
  const { kind, ...ref } = body;
  if (body.kind === 'missed') await handleMissed(c.env.KV, body);
  else if (!(await handleSos(c.env.KV, body.route_id, body.at))) return fail(c, 'handled', 'NOT_FOUND');
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `bus.${kind}_handled`, meta: ref });
  return c.json({ ok: true });
}

async function getBoarding(c: Ctx) {
  const query = dayBody.safeParse(c.req.query());
  const today = todayIst();
  if (!query.success || query.data.date > today || query.data.date < addDays(today, -RIDE_DAYS)) {
    return fail(c, 'boarding', 'VALIDATION');
  }
  const route = await getRoute(c.env.KV, query.data.route_id);
  if (!route) return fail(c, 'boarding', 'NOT_FOUND');
  return c.json({ data: await boardingOfDay(c.env.KV, route, query.data.date) });
}

async function putOfficePhone(c: Ctx) {
  const body = await read(c, phoneBody);
  if (!body) return fail(c, 'office_phone', 'VALIDATION');
  await saveOfficePhone(c.env.KV, body.phone);
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: 'bus.office_phone', meta: {} });
  return c.json({ office_phone: body.phone || null });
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
  app.post('/v1/driver/bus/leave', driverAuth, postLeave);
  app.delete('/v1/driver/bus/leave/:leaveId', driverAuth, deleteLeave);
  app.post('/v1/driver/bus/start', driverAuth, drivesToday, postStart);
  app.post('/v1/driver/bus/position', driverAuth, drivesToday, postPosition);
  app.post('/v1/driver/bus/reached', driverAuth, drivesToday, postReached);
  app.post('/v1/driver/bus/report', driverAuth, drivesToday, postReport);
  app.post('/v1/driver/bus/end', driverAuth, drivesToday, postEnd);
  app.post('/v1/driver/bus/list', driverAuth, drivesToday, postList);
  app.post('/v1/driver/bus/sos', driverAuth, drivesToday, postSos);
  app.post('/v1/driver/bus/sos/cancel', driverAuth, drivesToday, postSosCancel);

  app.get('/v1/admin/bus/live', ...admin, getLive);
  app.get('/v1/admin/bus/alerts', ...admin, getOfficeAlerts);
  app.post('/v1/admin/bus/alerts/handled', ...admin, postHandled);
  app.get('/v1/admin/bus/boarding', ...admin, getBoarding);
  app.put('/v1/admin/bus/office-phone', ...admin, putOfficePhone);
  app.post('/v1/admin/bus/routes/:routeId/driver-link', ...admin, postDriverLink);
  app.delete('/v1/admin/bus/routes/:routeId/driver-link', ...admin, deleteDriverLink);
  app.post('/v1/admin/bus/routes/:routeId/end-trip', ...admin, postAdminEnd);

  app.get('/v1/linked-contact/bus/live', ...parent, getParentLive);
  app.put('/v1/linked-contact/bus/near', ...parent, putNear);
}
