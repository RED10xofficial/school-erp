type ResetRecord = {
  userId: string;
  expiresAt: number;
  used: boolean;
};

const PREFIX = 'reset:';
const TEST_SEAM_KEY = 'reset:test';
const TTL_S = 60 * 60; // 1 hour

async function hashToken(token: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function issueResetToken(
  kv: KVNamespace,
  userId: string,
  { exposeTestKey }: { exposeTestKey: boolean },
): Promise<string> {
  const token = crypto.randomUUID() + crypto.randomUUID();
  const hash = await hashToken(token);
  const record: ResetRecord = {
    userId,
    expiresAt: Date.now() + TTL_S * 1000,
    used: false,
  };
  await kv.put(`${PREFIX}${hash}`, JSON.stringify(record), { expirationTtl: TTL_S });
  // Test seam — F2-AC4/AC8 read reset:test in ENVIRONMENT=dev
  if (exposeTestKey) await kv.put(TEST_SEAM_KEY, token, { expirationTtl: TTL_S });
  return token;
}

export async function consumeResetToken(
  kv: KVNamespace,
  token: string,
): Promise<{ ok: true; userId: string } | { ok: false; reason: 'invalid' | 'expired' | 'used' }> {
  const hash = await hashToken(token);
  const raw = await kv.get(`${PREFIX}${hash}`);
  if (!raw) return { ok: false, reason: 'invalid' };
  const record = JSON.parse(raw) as ResetRecord;
  if (record.used) return { ok: false, reason: 'used' };
  if (record.expiresAt <= Date.now()) return { ok: false, reason: 'expired' };
  record.used = true;
  await kv.put(`${PREFIX}${hash}`, JSON.stringify(record), { expirationTtl: 60 });
  await kv.delete(TEST_SEAM_KEY);
  return { ok: true, userId: record.userId };
}
