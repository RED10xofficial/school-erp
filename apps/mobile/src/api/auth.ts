import { apiFetch } from './http';

export type ActiveMode = 'Admin' | 'Teacher' | 'LinkedContact';

export type MeUser = {
  id: string;
  email: string;
  phone?: string;
  display_name: string;
  roles: string[];
  active_mode?: ActiveMode | null;
  active_student_id?: string | null;
};


export type MeResponse = {
  user: MeUser;
  requires_mode_selection: boolean;
  available_modes: ActiveMode[];
};

export async function loginMobile(identifier: string, password: string) {
  return apiFetch('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

/** F50 — `answer`: last 4 digits of the guardian's phone, or a child's admission number. */
export async function joinMobile(code: string, answer: string, password: string) {
  return apiFetch('/v1/auth/join', { method: 'POST', body: JSON.stringify({ code, answer, password }) });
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
