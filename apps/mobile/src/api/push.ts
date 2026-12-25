import { apiFetch } from './http';

export type AlertKind = 'attendance' | 'bus' | 'requests' | 'health' | 'events';
export type AlertPreferences = Record<AlertKind, boolean>;
/** `available` is false when the school's server has no push service. */
export type PushSettings = { available: boolean; preferences: AlertPreferences };

const BASE = '/v1/linked-contact/notifications';

export function getPushSettingsMobile(token: string) {
  return apiFetch(BASE, { method: 'GET' }, token);
}

export function registerPushDeviceMobile(token: string, device: { token: string; language: 'en' | 'ml' }) {
  return apiFetch(`${BASE}/device`, { method: 'PUT', body: JSON.stringify(device) }, token);
}

export function savePushPreferencesMobile(token: string, patch: Partial<AlertPreferences>) {
  return apiFetch(`${BASE}/preferences`, { method: 'PUT', body: JSON.stringify(patch) }, token);
}
