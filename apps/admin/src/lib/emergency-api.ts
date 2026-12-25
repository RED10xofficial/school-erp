import { request } from './request';

export const EMERGENCY_KINDS = ['holiday', 'closing_early', 'bus', 'safety', 'other'] as const;
export type EmergencyKind = (typeof EMERGENCY_KINDS)[number];
export type EmergencyState = 'active' | 'clear';
export type EmergencyText = { en: string; ml: string };
export type EmergencyAudience =
  | { type: 'school' }
  | { type: 'classes'; class_ids: string[] }
  | { type: 'bus_route'; route_id: string };

/** `phones` is how many phones got an alert. */
export type SendProgress = { done: boolean; checked: number; total: number; phones: number };

export type Emergency = {
  id: string;
  kind: EmergencyKind;
  audience: EmergencyAudience;
  version: number;
  state: EmergencyState;
  ended: boolean;
  updates: { state: EmergencyState; text: EmergencyText; at: string }[];
  sending: SendProgress | null;
};

export type EmergencyInput = {
  kind: EmergencyKind;
  audience: EmergencyAudience;
  text: EmergencyText;
  holiday?: { title: string; start_date: string; end_date: string };
};

export type EmergencyRow = {
  id: string;
  kind: 'family' | 'teacher';
  name: string;
  class_label: string | null;
  guardian: string | null;
  phone: string | null;
  no_app: boolean;
  seen_at: string | null;
  seen_by: string | null;
};

export type QuietHours = { enabled: boolean; from: string; to: string; rest_days: boolean };

const BASE = '/v1/admin/emergencies';
const one = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

export const emergencyApi = {
  list: () => request<{ data: Emergency[] }>(BASE),
  preview: (audience: EmergencyAudience) =>
    request<{ children: number; teachers: number }>(`${BASE}/preview`, 'POST', audience),
  create: (input: EmergencyInput & { request_id: string }) =>
    request<Emergency & { holiday_added: boolean }>(BASE, 'POST', input),
  update: (id: string, input: { version: number; state: EmergencyState; text: EmergencyText }) =>
    request<Emergency>(`${one(id)}/update`, 'POST', input),
  sendNext: (id: string) => request<SendProgress>(`${one(id)}/send-next`, 'POST'),
  report: (id: string, offset: number) =>
    request<{ rows: EmergencyRow[]; next_offset: number | null }>(`${one(id)}/report?offset=${offset}`),
  quietHours: () => request<QuietHours>('/v1/admin/quiet-hours'),
  saveQuietHours: (hours: QuietHours) => request<QuietHours>('/v1/admin/quiet-hours', 'PUT', hours),
};
