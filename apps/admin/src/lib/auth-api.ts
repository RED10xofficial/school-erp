export type ApiError = { error?: { code?: string; message?: string } };

export type MeUser = {
  id: string;
  email: string;
  display_name: string;
  roles: string[];
};

export type MeResponse = {
  user: MeUser;
};

async function parseJson<T>(res: Response): Promise<T> {
  return res.json() as Promise<T>;
}

export async function login(identifier: string, password: string) {
  const res = await fetch('/v1/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-Client': 'web' },
    body: JSON.stringify({ identifier, password }),
  });
  const body = await parseJson<{ user: MeUser } & ApiError>(res);
  return { ok: res.ok, status: res.status, body };
}

export async function logout() {
  const res = await fetch('/v1/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
  return { ok: res.ok, status: res.status };
}

export async function getMe() {
  const res = await fetch('/v1/me', { credentials: 'include' });
  const body = await parseJson<MeResponse & ApiError>(res);
  return { ok: res.ok, status: res.status, body };
}

export async function forgotPassword(identifier: string) {
  const res = await fetch('/v1/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier }),
  });
  return { ok: res.ok, status: res.status };
}

export async function resetPassword(token: string, password: string) {
  const res = await fetch('/v1/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  });
  const body = await parseJson<ApiError>(res);
  return { ok: res.ok, status: res.status, body };
}
