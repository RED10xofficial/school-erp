/** F47 — adding and opening files. */
import { type Context, type Hono } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { classPhotoConsent } from './photo-consent';
import { mayOpenFile } from './file-access';
import { getFileRecord, MAX_BYTES, readFile, saveFile } from './file-store';

const FEATURE = 'files';
type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

const FAILURES = {
  BAD_FILE: [422, 'Only whole JPEG, PNG and PDF files can be added'],
  FILE_TOO_LARGE: [413, 'The file is larger than 10 MB'],
  TOO_MANY_FILES: [429, 'Too many files today'],
  NOT_FOUND: [404, 'File not found'],
  NOT_ASSIGNED: [403, 'You do not teach this class'],
} as const;

function fail(c: Ctx, action: string, code: keyof typeof FAILURES) {
  logFeatureError(c, FEATURE, action, code);
  const [status, message] = FAILURES[code];
  return c.json({ error: { code, message } }, status);
}

/** Stops reading at the limit, whatever length the client announced. */
async function readLimited(body: ReadableStream<Uint8Array> | null): Promise<Uint8Array | null> {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The name is in a header, as an address would end up in logs. */
function fileName(c: Ctx): string {
  try {
    return decodeURIComponent(c.req.header('X-File-Name') ?? '');
  } catch {
    return '';
  }
}

async function postFile(c: Ctx) {
  const bytes = await readLimited(c.req.raw.body as ReadableStream<Uint8Array> | null);
  if (!bytes) return fail(c, 'add', 'FILE_TOO_LARGE');
  const result = await saveFile(c.env, c.get('userId'), { name: fileName(c), bytes });
  if (!result.ok) return fail(c, 'add', result.code);
  logFeatureSuccess(c, FEATURE, 'add', { type: result.file.type, size: result.file.size });
  return c.json(result.file, 201);
}

async function getFile(c: Ctx) {
  const row = await getFileRecord(c.env.KV, c.req.param('fileId') ?? '');
  const allowed =
    row &&
    (await mayOpenFile(
      c.env.KV,
      {
        userId: c.get('userId'),
        isAdmin: c.get('user').roles.includes('Admin'),
        activeMode: c.get('activeMode'),
        activeStudentId: c.get('session').activeStudentId ?? null,
      },
      row,
    ));
  const object = allowed ? await readFile(c.env, row.id) : null;
  // The same answer for a file that is not theirs, so that nobody learns that it exists.
  if (!row || !object) return fail(c, 'open', 'NOT_FOUND');
  if (row.owner?.kind === 'leave' && c.get('activeMode') !== 'LinkedContact') {
    // A medical certificate: the school can show who opened it (F49).
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'leave.certificate_open',
      meta: { application_id: row.owner.id, file_id: row.id },
    });
  }
  logFeatureSuccess(c, FEATURE, 'open', { file_id: row.id });
  return new Response(object.body as ReadableStream, {
    headers: {
      'Content-Type': row.type,
      'Content-Length': String(row.size),
      // Never shown as a page of this site, whatever is in it.
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(row.name)}`,
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
    },
  });
}

async function getPhotoConsent(c: Ctx) {
  const result = await classPhotoConsent(c.env.KV, c.get('userId'), c.req.query('assignment_id') ?? null);
  return result ? c.json(result) : fail(c, 'photo_consent', 'NOT_ASSIGNED');
}

export function registerFileRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  app.post('/v1/files', sessionAuth, postFile);
  app.get('/v1/files/:fileId', sessionAuth, getFile);
  app.get(
    '/v1/teacher/photo-consent',
    sessionAuth,
    requireCapability('Teacher'),
    requireMode('Teacher'),
    getPhotoConsent,
  );
}
