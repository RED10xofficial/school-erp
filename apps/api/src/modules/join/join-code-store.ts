import { withKeyLock } from '../../lib/key-lock';

/**
 * F50 — personal codes that let a guardian open their account from a printed slip.
 * Only a hash is stored. A code works once, and a new one ends the old one.
 */
export const JOIN_CODE_DAYS = 14;
const TTL_S = JOIN_CODE_DAYS * 24 * 60 * 60;
/** Wrong answers before the code stops working: a found slip must not allow guessing. */
export const JOIN_ATTEMPTS = 5;
/** No 0/O, 1/I/L: people type these from paper. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 10;

const CODE = 'join:code:';
const CONTACT = 'join:contact:';

export type JoinCode = { contact_id: string; expires_at: number; attempts: number };
type ContactCode = { hash: string; expires_at: number };

const now = () => Date.now();

/** What a person typed or scanned, without the dash, spaces and small letters. */
export function cleanJoinCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  return code.length === LENGTH && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

function randomCode(): string {
  let code = '';
  while (code.length < LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // Drop the top of the range, so every letter is equally likely.
    if (byte! < ALPHABET.length * 8) code += ALPHABET[byte! % ALPHABET.length];
  }
  return code;
}

export async function hashJoinCode(code: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Typed reads skip the per-request cache, so a request that waited for the lock sees the newest state.
async function read<T extends { expires_at: number }>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key, { type: 'text' });
  const row = raw ? (JSON.parse(raw) as T) : null;
  return row && row.expires_at > now() ? row : null;
}

const secondsLeft = (expiresAt: number) => Math.max(60, Math.ceil((expiresAt - now()) / 1000));

export async function makeJoinCode(kv: KVNamespace, contactId: string): Promise<{ code: string; expires_at: number }> {
  await dropJoinCode(kv, contactId);
  const code = randomCode();
  const hash = await hashJoinCode(code);
  const expires_at = now() + TTL_S * 1000;
  const row: JoinCode = { contact_id: contactId, expires_at, attempts: 0 };
  await kv.put(`${CODE}${hash}`, JSON.stringify(row), { expirationTtl: TTL_S });
  await kv.put(`${CONTACT}${contactId}`, JSON.stringify({ hash, expires_at } satisfies ContactCode), {
    expirationTtl: TTL_S,
  });
  return { code, expires_at };
}

/** When this guardian's unused code ends, or null without one. */
export const joinCodeUntil = async (kv: KVNamespace, contactId: string) =>
  (await read<ContactCode>(kv, `${CONTACT}${contactId}`))?.expires_at ?? null;

/** Also called when the office sets a password or removes the guardian: an old slip must stop working. */
export async function dropJoinCode(kv: KVNamespace, contactId: string): Promise<void> {
  const current = await read<ContactCode>(kv, `${CONTACT}${contactId}`);
  if (!current) return;
  await kv.delete(`${CODE}${current.hash}`);
  await kv.delete(`${CONTACT}${contactId}`);
}

export type JoinResult =
  | { ok: true; contact_id: string }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'answer'; left: number; contact_id: string };

/** Uses up the code if `check` accepts the answer; counts a wrong answer otherwise. */
export async function takeJoinCode(
  kv: KVNamespace,
  code: string,
  check: (contactId: string) => Promise<'yes' | 'no' | 'closed'>,
): Promise<JoinResult> {
  const hash = await hashJoinCode(code);
  const key = `${CODE}${hash}`;
  return withKeyLock(key, async () => {
    const row = await read<JoinCode>(kv, key);
    if (!row) return { ok: false, reason: 'invalid' };
    const answer = await check(row.contact_id);
    if (answer === 'closed') return { ok: false, reason: 'invalid' };
    if (answer === 'yes') {
      await dropJoinCode(kv, row.contact_id);
      return { ok: true, contact_id: row.contact_id };
    }
    const attempts = row.attempts + 1;
    if (attempts >= JOIN_ATTEMPTS) await dropJoinCode(kv, row.contact_id);
    else {
      await kv.put(key, JSON.stringify({ ...row, attempts }), { expirationTtl: secondsLeft(row.expires_at) });
    }
    return { ok: false, reason: 'answer', left: JOIN_ATTEMPTS - attempts, contact_id: row.contact_id };
  });
}
