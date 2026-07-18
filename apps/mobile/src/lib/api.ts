// ponytail: wire EXPO_PUBLIC_API_URL via app.config.ts when EAS builds land
const API_BASE = 'http://localhost:8787';

export type ActiveMode = 'Admin' | 'Teacher' | 'LinkedContact';

export type MeUser = {
  id: string;
  email: string;
  display_name: string;
  roles: string[];
  active_mode?: ActiveMode | null;
  active_student_id?: string | null;
};

export type LinkedChildSummary = {
  student_id: string;
  display_name: string;
  class_name: string;
  division_name: string;
};

export type LinkedChildrenPage = {
  items: LinkedChildSummary[];
  total_active: number;
  search_enabled: boolean;
  next_cursor: string | null;
};

export type DashboardSection = {
  id: string;
  title: string;
  placeholder: string;
  href: string | null;
};

export type DashboardShell = {
  student: LinkedChildSummary;
  sections: DashboardSection[];
};

export type MeResponse = {
  user: MeUser;
  requires_mode_selection: boolean;
  available_modes: ActiveMode[];
};

type ApiError = { error?: { code?: string; message?: string } };

type ApiBody = ApiError &
  Partial<MeResponse> & { access_token?: string; active_mode?: ActiveMode; user?: MeUser };

async function apiFetch(path: string, init: RequestInit, token?: string | null) {
  const headers = new Headers(init.headers);
  headers.set('X-Client', 'mobile');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const text = await res.text();
  const body: ApiBody = text ? (JSON.parse(text) as ApiBody) : {};
  return { ok: res.ok, status: res.status, body };
}

export async function loginMobile(identifier: string, password: string) {
  return apiFetch('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

export async function logoutMobile(token: string) {
  return apiFetch('/v1/auth/logout', { method: 'POST' }, token);
}

export async function getMeMobile(token: string) {
  return apiFetch('/v1/me', { method: 'GET' }, token);
}

export async function postModeMobile(token: string, mode: 'Teacher' | 'LinkedContact') {
  return apiFetch(
    '/v1/mode',
    { method: 'POST', body: JSON.stringify({ mode }) },
    token,
  );
}

export async function forgotPasswordMobile(identifier: string) {
  return apiFetch('/v1/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ identifier }),
  });
}

export async function resetPasswordMobile(token: string, password: string) {
  return apiFetch('/v1/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export async function listChildrenMobile(token: string, q?: string, cursor?: string) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);
  const qs = params.toString();
  return apiFetch(`/v1/linked-contact/children${qs ? `?${qs}` : ''}`, { method: 'GET' }, token);
}

export async function setActiveChildMobile(token: string, studentId: string) {
  return apiFetch(
    '/v1/me/active-child',
    { method: 'PUT', body: JSON.stringify({ student_id: studentId }) },
    token,
  );
}

export async function getDashboardMobile(token: string) {
  return apiFetch('/v1/linked-contact/dashboard', { method: 'GET' }, token);
}
