/** F60 — the office's list of buses, drivers, relief drivers and drivers' leave. */
import { type Context, type Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, notifyBusRelief } from '../push/notify';
import { getLinkedContact, linksForStudent } from '../roster/roster-store';
import { getRoute, listActiveEnrolments } from './bus-store';
import { cancelCover, createCover, dropLinks, removeDriverLink } from './driver-link';
import {
  answerLeave,
  coverBody,
  driverBody,
  fleetView,
  getFleet,
  leaveAnswerBody,
  removeDriver,
  removeVehicle,
  saveDriver,
  saveVehicle,
  vehicleBody,
  type FleetError,
} from './fleet-store';
import { isOnTheRoad } from './trip-store';

const FEATURE = 'bus_fleet';
type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const ERRORS: Record<FleetError | 'VALIDATION' | 'TRIP_RUNNING', [status: 404 | 409 | 422, message: string]> = {
  NOT_FOUND: [404, 'Not found'],
  VALIDATION: [422, 'Invalid request'],
  SAME_NUMBER: [409, 'There is already a bus with this number'],
  ROUTE_TAKEN: [409, 'Another one already has this route'],
  BAD_DAYS: [422, 'Choose days from today on, at most 60'],
  OWN_ROUTE: [409, 'This is the driver of the route'],
  COVERED: [409, 'Another relief driver has this route on some of these days'],
  DRIVER_BUSY: [409, 'This driver is on leave or drives another route on some of these days'],
  LICENCE: [409, 'The licence of this driver runs out before the last day'],
  TOO_MANY: [409, 'Too many'],
  TRIP_RUNNING: [409, 'The bus is on the road. Wait until the trip has ended'],
};

function fail(c: Ctx, action: string, code: keyof typeof ERRORS) {
  const [status, message] = ERRORS[code];
  logFeatureError(c, FEATURE, action, code);
  return c.json({ error: { code, message } }, status);
}

const read = async <T extends z.ZodTypeAny>(c: Ctx, schema: T): Promise<z.output<T> | null> => {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
};

/** Ids only: the activity record outlives the driver's own. */
async function done(c: Ctx, action: string, meta: Record<string, string>, extra: object = {}) {
  await appendAuditEvent(c.env.KV, { actorUserId: c.get('userId'), action: `bus.${action}`, meta });
  logFeatureSuccess(c, FEATURE, action, meta);
  return c.json({ ...fleetView(await getFleet(c.env.KV)), ...extra });
}

const param = (c: Ctx, name: string) => c.req.param(name) ?? '';
const knownRoute = async (kv: KVNamespace, id: string | null) => id === null || !!(await getRoute(kv, id));

async function putVehicle(c: Ctx) {
  const body = await read(c, vehicleBody);
  if (!body || !(await knownRoute(c.env.KV, body.route_id))) return fail(c, 'vehicle', 'VALIDATION');
  const result = await saveVehicle(c.env.KV, c.req.param('id') ?? null, body);
  return result.ok ? done(c, 'vehicle_save', { vehicle_id: result.value.id }) : fail(c, 'vehicle', result.code);
}

async function deleteVehicle(c: Ctx) {
  const id = param(c, 'id');
  const result = await removeVehicle(c.env.KV, id);
  return result.ok ? done(c, 'vehicle_delete', { vehicle_id: id }) : fail(c, 'vehicle_delete', result.code);
}

/** A driver who leaves a route still has its link on the phone, so the link ends with it. */
async function leavesRouteOnTheRoad(kv: KVNamespace, driverId: string, nextRoute: string | null) {
  const route = (await getFleet(kv)).drivers.find((d) => d.id === driverId)?.route_id;
  return !!route && route !== nextRoute && isOnTheRoad(kv, route);
}

async function putDriver(c: Ctx) {
  const kv = c.env.KV;
  const id = c.req.param('id') ?? null;
  const body = await read(c, driverBody);
  if (!body || !(await knownRoute(kv, body.route_id))) return fail(c, 'driver', 'VALIDATION');
  if (id && (await leavesRouteOnTheRoad(kv, id, body.route_id))) return fail(c, 'driver', 'TRIP_RUNNING');
  const result = await saveDriver(kv, id, body);
  if (!result.ok) return fail(c, 'driver', result.code);
  if (result.value.left_route) await removeDriverLink(kv, result.value.left_route);
  return done(c, 'driver_save', { driver_id: result.value.driver.id });
}

async function deleteDriver(c: Ctx) {
  const kv = c.env.KV;
  const id = param(c, 'id');
  const today = (await getFleet(kv)).covers.filter((cover) => cover.driver_id === id);
  const busy = await Promise.all(today.map((cover) => isOnTheRoad(kv, cover.route_id)));
  if (busy.includes(true) || (await leavesRouteOnTheRoad(kv, id, null))) return fail(c, 'driver_delete', 'TRIP_RUNNING');
  const result = await removeDriver(kv, id);
  if (!result.ok) return fail(c, 'driver_delete', result.code);
  await dropLinks(kv, result.value.hashes);
  if (result.value.left_route) await removeDriverLink(kv, result.value.left_route);
  return done(c, 'driver_delete', { driver_id: id });
}

async function postCover(c: Ctx) {
  const kv = c.env.KV;
  const body = await read(c, coverBody);
  const route = body && (await getRoute(kv, body.route_id));
  if (!body || !route?.active) return fail(c, 'relief', 'VALIDATION');
  const result = await createCover(kv, body);
  if (!result.ok) return fail(c, 'relief', result.code);
  const { cover, key } = result.value;
  const riders = (await listActiveEnrolments(kv)).filter((e) => e.route_id === route.id);
  await afterResponse(c, notifyBusRelief(c.env, riders.map((e) => e.student_id)));
  return done(c, 'relief_add', { route_id: route.id, driver_id: body.driver_id, cover_id: cover.id }, { key });
}

async function deleteCover(c: Ctx) {
  const id = param(c, 'id');
  const result = await cancelCover(c.env.KV, id);
  return result.ok ? done(c, 'relief_delete', { cover_id: id }) : fail(c, 'relief_delete', result.code);
}

async function postLeaveAnswer(c: Ctx) {
  const body = await read(c, leaveAnswerBody);
  if (!body) return fail(c, 'leave_answer', 'VALIDATION');
  const result = await answerLeave(c.env.KV, param(c, 'id'), body);
  if (!result.ok) return fail(c, 'leave_answer', result.code);
  return done(c, 'driver_leave_answer', { leave_id: result.value.id, status: result.value.status });
}

/**
 * For the school's own work in the Motor Vehicles Department's app: one guardian for each child on
 * the route, never one the school has paused or restricted. No child is named.
 */
async function postGuardianPhones(c: Ctx) {
  const kv = c.env.KV;
  const route = await getRoute(kv, param(c, 'routeId'));
  if (!route) return fail(c, 'guardian_phones', 'NOT_FOUND');
  const riders = (await listActiveEnrolments(kv)).filter((e) => e.route_id === route.id);
  const found = await Promise.all(
    riders.map(async (rider) => {
      const links = (await linksForStudent(kv, rider.student_id)).filter((l) => l.status === 'active' && !l.is_restricted);
      const link = links.find((l) => l.is_primary_guardian) ?? links[0];
      const contact = link && (await getLinkedContact(kv, link.linked_contact_id));
      return contact?.status === 'active' ? contact : null;
    }),
  );
  const guardians = new Map(found.flatMap((g) => (g ? [[g.id, g] as const] : [])));
  const rows = [...guardians.values()].map((g) => ({ name: g.display_name, phone: g.phone }));
  await appendAuditEvent(kv, {
    actorUserId: c.get('userId'),
    action: 'bus.guardian_phones',
    meta: { route_id: route.id, count: String(rows.length) },
  });
  return c.json({
    data: rows.filter((r) => r.phone).sort((a, b) => a.name.localeCompare(b.name)),
    without_phone: rows.filter((r) => !r.phone).map((r) => r.name),
  });
}

export function registerBusFleetRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const base = '/v1/admin/bus';
  app.get(`${base}/fleet`, ...admin, async (c) => c.json(fleetView(await getFleet(c.env.KV))));
  app.post(`${base}/vehicles`, ...admin, putVehicle);
  app.put(`${base}/vehicles/:id`, ...admin, putVehicle);
  app.delete(`${base}/vehicles/:id`, ...admin, deleteVehicle);
  app.post(`${base}/drivers`, ...admin, putDriver);
  app.put(`${base}/drivers/:id`, ...admin, putDriver);
  app.delete(`${base}/drivers/:id`, ...admin, deleteDriver);
  app.post(`${base}/relief`, ...admin, postCover);
  app.delete(`${base}/relief/:id`, ...admin, deleteCover);
  app.post(`${base}/driver-leave/:id/answer`, ...admin, postLeaveAnswer);
  app.post(`${base}/routes/:routeId/guardian-phones`, ...admin, postGuardianPhones);
}
