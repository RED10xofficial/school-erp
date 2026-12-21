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

function jsonHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json' };
}

export type DefinedExam = {
  id: string;
  name: string;
  sort_order: number;
  school_year: string;
};

export type DefinedExamPage = {
  data: DefinedExam[];
};

export const examsApi = {
  list() {
    return request<DefinedExamPage>('/v1/admin/defined-exams');
  },
  create(input: { name: string; sort_order?: number }) {
    return request<DefinedExam>('/v1/admin/defined-exams', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(input),
    });
  },
  update(examId: string, input: { name?: string; sort_order?: number }) {
    return request<DefinedExam>(`/v1/admin/defined-exams/${examId}`, {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify(input),
    });
  },
  remove(examId: string) {
    return request<void>(`/v1/admin/defined-exams/${examId}`, { method: 'DELETE' });
  },
};
