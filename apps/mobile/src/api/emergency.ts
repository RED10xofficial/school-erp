import { apiFetch } from './http';

export type EmergencyMessage = {
  id: string;
  version: number;
  state: 'active' | 'clear';
  /** One of the two may be empty. */
  text: { en: string; ml: string };
  sent_at: string;
  seen_at: string | null;
};

export function listEmergenciesMobile(token: string) {
  return apiFetch('/v1/emergencies', { method: 'GET' }, token);
}

export function confirmEmergencyMobile(token: string, { id, version }: EmergencyMessage) {
  const path = `/v1/emergencies/${encodeURIComponent(id)}/seen`;
  return apiFetch(path, { method: 'POST', body: JSON.stringify({ version }) }, token);
}
