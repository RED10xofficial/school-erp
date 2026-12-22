import type { ApiError } from './auth-api';

type ApiResult<T> = { ok: true; body: T } | { ok: false; status: number; body: ApiError };

export type ImportKind = 'students' | 'teachers';

/** One spreadsheet row: its row number plus the text of each column. */
export type ImportRow = { row: number } & Record<string, string | number>;

export type ImportCheckRow = {
  row: number;
  status: 'ready' | 'exists' | 'error';
  errors: Array<{ field: string; code: string }>;
};

export type ImportCheck = {
  rows: ImportCheckRow[];
  /** Emails that will get a new account, and so need a password. */
  new_emails: string[];
};

export type ImportResultRow = {
  row: number;
  status: 'created' | 'exists' | 'error' | 'failed';
  new_emails: string[];
};

/** The API saves at most this many rows per call. */
export const IMPORT_BATCH = 10;

/** Returns null when the server could not be reached. */
async function post<T>(path: string, payload: unknown): Promise<ApiResult<T> | null> {
  try {
    const res = await fetch(`/v1/admin/roster/import${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = (await res.json()) as T & ApiError;
    return res.ok ? { ok: true, body } : { ok: false, status: res.status, body };
  } catch {
    return null;
  }
}

export const importApi = {
  check: (kind: ImportKind, rows: ImportRow[]) => post<ImportCheck>('/check', { kind, rows }),
  save: (kind: ImportKind, rows: ImportRow[], passwords: Record<string, string>) =>
    post<{ rows: ImportResultRow[] }>('', { kind, rows, passwords }),
};
