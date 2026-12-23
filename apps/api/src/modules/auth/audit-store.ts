import { auditTtlSeconds } from '../retention/retention-store';

export type AuditEvent = {
  id: string;
  actorUserId: string;
  action: string;
  at: string;
  meta?: Record<string, string>;
};

const PREFIX = 'audit:';

export async function appendAuditEvent(
  kv: KVNamespace,
  event: Omit<AuditEvent, 'id' | 'at'>,
): Promise<AuditEvent> {
  const record: AuditEvent = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    ...event,
  };
  await kv.put(`${PREFIX}${record.id}`, JSON.stringify(record), {
    expirationTtl: await auditTtlSeconds(kv),
  });
  return record;
}

export async function listAuditEvents(
  kv: KVNamespace & { store?: Map<string, string> },
): Promise<AuditEvent[]> {
  if (kv.store) {
    return [...kv.store.entries()]
      .filter(([k]) => k.startsWith(PREFIX))
      .map(([, v]) => JSON.parse(v) as AuditEvent);
  }
  return [];
}
