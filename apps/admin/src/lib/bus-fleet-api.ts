import { request, type ApiResult } from './request';

export const PAPERS = ['fitness', 'insurance', 'permit', 'pollution', 'tax'] as const;
export type Paper = (typeof PAPERS)[number];
export const VIDYA_STEPS = ['device', 'account', 'parents', 'tested'] as const;
export type VidyaStep = (typeof VIDYA_STEPS)[number];

export type VehicleInput = {
  number: string;
  route_id: string | null;
  papers: Record<Paper, string | null>;
  vidya: VidyaStep[];
};
export type Vehicle = VehicleInput & { id: string };
export type DriverInput = { name: string; phone: string; licence_until: string | null; route_id: string | null };
export type Driver = DriverInput & { id: string };
type Days = { from: string; to: string };
export type Cover = Days & { id: string; route_id: string; driver_id: string };
export type DriverLeaveStatus = 'open' | 'approved' | 'rejected';
export type OfficeDriverLeave = Days & {
  id: string;
  route_id: string;
  driver_id: string | null;
  status: DriverLeaveStatus;
  note: string | null;
};
type PaperDue = {
  of: 'vehicle' | 'driver';
  id: string;
  name: string;
  paper: Paper | 'licence';
  until: string;
  days: number;
};
export type Fleet = {
  vehicles: Vehicle[];
  drivers: Driver[];
  covers: Cover[];
  leaves: OfficeDriverLeave[];
  due: PaperDue[];
};

const base = '/v1/admin/bus';
const save = <T>(path: string, id: string | null, body: T): Promise<ApiResult<Fleet>> =>
  request<Fleet>(id ? `${base}/${path}/${encodeURIComponent(id)}` : `${base}/${path}`, id ? 'PUT' : 'POST', body);
const remove = (path: string, id: string) => request<Fleet>(`${base}/${path}/${encodeURIComponent(id)}`, 'DELETE');

/** F60 — buses, their papers, drivers, relief drivers and drivers' leave. */
export const busFleetApi = {
  get: () => request<Fleet>(`${base}/fleet`),
  saveVehicle: (id: string | null, body: VehicleInput) => save('vehicles', id, body),
  removeVehicle: (id: string) => remove('vehicles', id),
  saveDriver: (id: string | null, body: DriverInput) => save('drivers', id, body),
  removeDriver: (id: string) => remove('drivers', id),
  addRelief: (body: Omit<Cover, 'id'>) => request<Fleet & { key: string }>(`${base}/relief`, 'POST', body),
  removeRelief: (id: string) => remove('relief', id),
  answerLeave: (id: string, decision: 'approve' | 'reject', note: string | null) =>
    request<Fleet>(`${base}/driver-leave/${encodeURIComponent(id)}/answer`, 'POST', { decision, note }),
  guardianPhones: (routeId: string) =>
    request<{ data: { name: string; phone: string }[]; without_phone: string[] }>(
      `${base}/routes/${encodeURIComponent(routeId)}/guardian-phones`,
      'POST'
    ),
};

const KNOWN = [
  'SAME_NUMBER',
  'ROUTE_TAKEN',
  'BAD_DAYS',
  'OWN_ROUTE',
  'COVERED',
  'DRIVER_BUSY',
  'LICENCE',
  'TRIP_RUNNING',
];
/** The text for a refused change. */
export const fleetError = (res: { body: { error?: { code?: string } } }) => {
  const code = res.body.error?.code ?? '';
  return KNOWN.includes(code) ? `admin.bus.fleet.error.${code}` : 'admin.bus.error.save';
};

export const showDate = (iso: string, language: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(language === 'ml' ? 'ml-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
