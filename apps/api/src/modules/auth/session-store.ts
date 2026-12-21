export type ActiveMode = 'Admin' | 'Teacher' | 'LinkedContact';

export type SessionRecord = {
  id: string;
  userId: string;
  expiresAt: number;
  activeMode: ActiveMode | null;
  activeStudentId?: string | null;
};

const PREFIX = 'session:';
const USER_INDEX = 'user_sessions:';
const TTL_S = 60 * 60 * 24 * 14;

type SessionIndexEntry = { id: string; exp: number };

async function readUserIndex(kv: KVNamespace, userId: string): Promise<SessionIndexEntry[]> {
  const raw = await kv.get(`${USER_INDEX}${userId}`);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as SessionIndexEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Tracks a user's live sessions so they can all be revoked (password reset, deactivation). */
async function indexSession(kv: KVNamespace, userId: string, entry: SessionIndexEntry): Promise<void> {
  const now = Date.now();
  // Drop expired entries so the index stays bounded by the number of live sessions.
  const live = (await readUserIndex(kv, userId)).filter((e) => e.exp > now && e.id !== entry.id);
  live.push(entry);
  await kv.put(`${USER_INDEX}${userId}`, JSON.stringify(live), { expirationTtl: TTL_S });
}

export async function createSession(
  kv: KVNamespace,
  userId: string,
  activeMode: ActiveMode | null,
): Promise<SessionRecord> {
  const id = crypto.randomUUID();
  const expiresAt = Date.now() + TTL_S * 1000;
  const record: SessionRecord = { id, userId, expiresAt, activeMode };
  await kv.put(`${PREFIX}${id}`, JSON.stringify(record), { expirationTtl: TTL_S });
  await indexSession(kv, userId, { id, exp: expiresAt });
  return record;
}

export async function getSession(
  kv: KVNamespace,
  sessionId: string,
): Promise<SessionRecord | null> {
  const raw = await kv.get(`${PREFIX}${sessionId}`);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Partial<SessionRecord> & Pick<SessionRecord, 'id' | 'userId' | 'expiresAt'>;
  if (parsed.expiresAt <= Date.now()) {
    await kv.delete(`${PREFIX}${sessionId}`);
    return null;
  }
  const record: SessionRecord = {
    id: parsed.id,
    userId: parsed.userId,
    expiresAt: parsed.expiresAt,
    activeMode: parsed.activeMode ?? null,
    activeStudentId: parsed.activeStudentId ?? null,
  };
  return record;
}

export async function updateSessionMode(
  kv: KVNamespace,
  sessionId: string,
  activeMode: ActiveMode,
): Promise<SessionRecord | null> {
  const record = await getSession(kv, sessionId);
  if (!record) return null;
  const next: SessionRecord = { ...record, activeMode, activeStudentId: null };
  const ttl = Math.max(1, Math.floor((record.expiresAt - Date.now()) / 1000));
  await kv.put(`${PREFIX}${sessionId}`, JSON.stringify(next), { expirationTtl: ttl });
  return next;
}

export async function updateSessionActiveStudent(
  kv: KVNamespace,
  sessionId: string,
  activeStudentId: string | null,
): Promise<SessionRecord | null> {
  const record = await getSession(kv, sessionId);
  if (!record) return null;
  const next: SessionRecord = { ...record, activeStudentId };
  const ttl = Math.max(1, Math.floor((record.expiresAt - Date.now()) / 1000));
  await kv.put(`${PREFIX}${sessionId}`, JSON.stringify(next), { expirationTtl: ttl });
  return next;
}

export async function deleteSession(kv: KVNamespace, sessionId: string): Promise<void> {
  await kv.delete(`${PREFIX}${sessionId}`);
}

/** Signs a user out everywhere. Returns how many sessions were revoked. */
export async function revokeAllSessionsForUser(kv: KVNamespace, userId: string): Promise<number> {
  const entries = await readUserIndex(kv, userId);
  await Promise.all(entries.map((e) => kv.delete(`${PREFIX}${e.id}`)));
  await kv.delete(`${USER_INDEX}${userId}`);
  return entries.length;
}
