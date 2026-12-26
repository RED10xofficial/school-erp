import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const text = res.status === 204 ? '' : await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = {};
    }
  }
  const body = parsed as T & ApiError;
  if (!res.ok) return { ok: false, status: res.status, body };
  return { ok: true, body };
}

function send<T>(method: string, path: string, body?: unknown) {
  return request<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** `provider` is `demo`, the connected model's name, or null. */
export type AiSettings = { enabled: boolean; updated_at: string | null; provider: string | null };

export type AiConnectionKind = 'anthropic' | 'openai';
export type AiConnection = {
  kind: AiConnectionKind;
  base_url: string;
  model: string;
  data_location: string;
  dpa_confirmed_at: string;
  has_key: boolean;
};
export type AiConnectionInput = Pick<AiConnection, 'kind' | 'base_url' | 'model' | 'data_location'> & {
  api_key?: string;
  dpa_confirmed: true;
};
type ConnectionBody = { connection: AiConnection | null };

export type AiConsentRow = {
  student_id: string;
  name: string;
  class_name: string;
  division_name: string;
  primary_guardian: string | null;
  status: 'accepted' | 'withdrawn' | 'none';
  accepted_at: string | null;
  revoked_at: string | null;
};

export const aiApi = {
  settings: () => request<AiSettings>('/v1/admin/ai/settings'),
  setEnabled: (enabled: boolean) => send<AiSettings>('PUT', '/v1/admin/ai/settings', { enabled }),
  consents: () => request<{ data: AiConsentRow[] }>('/v1/admin/ai/consents'),
  connection: () => request<ConnectionBody>('/v1/admin/ai/connection'),
  connect: (input: AiConnectionInput) => send<ConnectionBody>('PUT', '/v1/admin/ai/connection', input),
  disconnect: () => send<ConnectionBody>('DELETE', '/v1/admin/ai/connection'),
  testConnection: () => send<{ ok: true }>('POST', '/v1/admin/ai/connection/test'),
};

// --- F24 admin copilot ---

export type CopilotTopic = 'attendance_today' | 'pending_leave' | 'overdue_fees' | 'bus_requests';

export type CopilotAction = { class_label: string | null } & (
  | { type: 'announce'; audience: 'school' | 'class' | 'division' | 'all_teachers' }
  | { type: 'fee_reminder'; min_days_overdue: number }
  | { type: 'event'; holiday: boolean }
);

export type CopilotProposal = {
  id: string;
  expires_at: string;
  action: CopilotAction;
  reach: { delivered: number; skipped: number } | null;
  draft: { title: string; body: string; start_date: string | null; end_date: string | null };
};

export type CopilotReply =
  | { kind: 'answer'; topic: CopilotTopic; class_label: string | null; data: Record<string, number> }
  | { kind: 'clarify'; reason: string }
  | { kind: 'proposal'; proposal: CopilotProposal };

export type CopilotContent = { title: string; body: string; start_date?: string; end_date?: string };

const COPILOT = '/v1/admin/copilot';

export const copilotApi = {
  settings: () => request<AiSettings>(`${COPILOT}/settings`),
  setEnabled: (enabled: boolean) => send<AiSettings>('PUT', `${COPILOT}/settings`, { enabled }),
  ask: (message: string) => send<CopilotReply>('POST', `${COPILOT}/messages`, { message }),
  approve: (id: string, content: CopilotContent) =>
    send<{ delivered_count: number | null }>('POST', `${COPILOT}/proposals/${id}/approve`, content),
  reject: (id: string) => send<unknown>('POST', `${COPILOT}/proposals/${id}/reject`),
};
