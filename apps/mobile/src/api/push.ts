import { apiFetch } from './http';

export type AlertKind = 'attendance' | 'bus' | 'requests' | 'health' | 'events' | 'chat' | 'homework';
export type AlertPreferences = Record<AlertKind, boolean>;
/** `available` is false when the school's server has no push service. */
export type PushSettings = {
  available: boolean;
  preferences: AlertPreferences;
  quiet_hours: Hours & { enabled: boolean; rest_days: boolean };
  /** Only for teachers. Null = only the school's quiet hours count. */
  office_hours?: Hours | null;
};
/** HH:MM */
export type Hours = { from: string; to: string };
export type PushRole = 'parent' | 'teacher';

const BASE = { parent: '/v1/linked-contact/notifications', teacher: '/v1/teacher/notifications' };

export function getPushSettingsMobile(token: string, role: PushRole) {
  return apiFetch(BASE[role], { method: 'GET' }, token);
}

export function registerPushDeviceMobile(
  token: string,
  device: { token: string; language: 'en' | 'ml' },
  role: PushRole,
) {
  return apiFetch(`${BASE[role]}/device`, { method: 'PUT', body: JSON.stringify(device) }, token);
}

export function savePushPreferencesMobile(token: string, patch: Partial<AlertPreferences>, role: PushRole) {
  return apiFetch(`${BASE[role]}/preferences`, { method: 'PUT', body: JSON.stringify(patch) }, token);
}

export function saveOfficeHoursMobile(token: string, office_hours: Hours | null) {
  return apiFetch(`${BASE.teacher}/office-hours`, { method: 'PUT', body: JSON.stringify({ office_hours }) }, token);
}
