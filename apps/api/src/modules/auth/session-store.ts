export type ActiveMode = 'Admin' | 'Teacher' | 'LinkedContact';

export type SessionRecord = {
  id: string;
  userId: string;
  expiresAt: number;
  activeMode: ActiveMode | null;
  activeStudentId?: string | null;
};

const PREFIX = 'session:';
const TTL_S = 60 * 60 * 24 * 14;

export async function createSession(
  kv: KVNamespace,
  userId: string,
  activeMode: ActiveMode | null,
): Promise<SessionRecord> {
  const id = crypto.randomUUID();
  const expiresAt = Date.now() + TTL_S * 1000;
  const record: SessionRecord = { id, userId, expiresAt, activeMode };
  await kv.put(`${PREFIX}${id}`, JSON.stringify(record), { expirationTtl: TTL_S });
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
