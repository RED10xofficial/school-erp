/**
 * F61 — the school's own AI service, chosen by an Admin.
 *
 * DPDP: nothing is sent until an Admin has confirmed a data processing agreement and said where
 * the service keeps data. Guardians agreed to a named recipient, so a different one asks them
 * again (see `aiNoticeVersion`). The key is encrypted before it is stored and never sent back.
 */
import type { Env } from '../../env';

export const AI_CONNECTION_KINDS = ['anthropic', 'openai'] as const;
export type AiConnectionKind = (typeof AI_CONNECTION_KINDS)[number];

export type AiConnection = {
  /** `openai`: any service that speaks the chat completions format, hosted or run by the school. */
  kind: AiConnectionKind;
  base_url: string;
  model: string;
  data_location: string;
  dpa_confirmed_at: string;
  updated_at: string;
  key: { iv: string; data: string } | null;
};

export type ConnectionInput = {
  kind: AiConnectionKind;
  base_url: string;
  model: string;
  data_location: string;
  /** Omitted: keep the stored key, for the same host only. */
  api_key?: string;
};

export type ConnectionFailure = 'AI_URL_NOT_ALLOWED' | 'AI_KEY_REQUIRED' | 'AI_KEY_SECRET_MISSING';

const KEY = 'ai:connection';
/** Local development only; staging and production need the AI_KEY_SECRET secret. */
const DEV_SECRET = 'classsync-local-dev-ai-key';

type SecretEnv = Pick<Env, 'ENVIRONMENT' | 'AI_KEY_SECRET'>;

const isDev = (env: SecretEnv) => (env.ENVIRONMENT ?? 'dev') === 'dev';

export async function getConnection(kv: KVNamespace): Promise<AiConnection | null> {
  // A typed read skips the per-request cache, so a disconnect counts at once.
  const raw = await kv.get(KEY, { type: 'text' });
  return raw ? (JSON.parse(raw) as AiConnection) : null;
}

export const connectionHost = (connection: Pick<AiConnection, 'base_url'>) => new URL(connection.base_url).host;

/** What the screens may see: everything but the key. */
export function publicConnection(connection: AiConnection) {
  const { key, ...rest } = connection;
  return { ...rest, has_key: key != null };
}

/** Internal addresses would let the setting be used to reach things behind the server. */
function isPrivateHost(host: string): boolean {
  if (host === 'localhost' || host.startsWith('[') || /\.(local|internal|localhost)$/.test(host)) return true;
  // Public services are reached by name, so no number address is accepted.
  return /^[\d.]+$/.test(host) || !host.includes('.');
}

/** The base URL without a trailing slash, or null when it must not be used. */
export function checkBaseUrl(env: SecretEnv, value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.username || url.password || url.search || url.hash) return null;
  // A model on the developer's own computer is allowed in local development only.
  const local = isDev(env) && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  if (!local && (url.protocol !== 'https:' || isPrivateHost(url.hostname))) return null;
  return url.href.replace(/\/+$/, '');
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function cryptoKey(env: SecretEnv): Promise<CryptoKey | null> {
  const secret = env.AI_KEY_SECRET || (isDev(env) ? DEV_SECRET : '');
  if (!secret) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** The key in plain text, only for calling the service. Null when it cannot be opened. */
export async function connectionKey(env: SecretEnv, connection: AiConnection): Promise<string | null> {
  if (!connection.key) return '';
  const key = await cryptoKey(env);
  if (!key) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(connection.key.iv) },
      key,
      fromBase64(connection.key.data),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

export async function saveConnection(
  env: SecretEnv & { KV: KVNamespace },
  input: ConnectionInput,
): Promise<{ ok: true; connection: AiConnection } | { ok: false; code: ConnectionFailure }> {
  const base_url = checkBaseUrl(env, input.base_url);
  if (!base_url) return { ok: false, code: 'AI_URL_NOT_ALLOWED' };
  const current = await getConnection(env.KV);
  let key: AiConnection['key'] = null;
  if (input.api_key) {
    const secret = await cryptoKey(env);
    if (!secret) return { ok: false, code: 'AI_KEY_SECRET_MISSING' };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, secret, new TextEncoder().encode(input.api_key));
    key = { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
  } else if (current && connectionHost(current) === new URL(base_url).host) {
    // A stored key is never carried to another host.
    key = current.key;
  }
  // A school's own model on this computer may need no key; a hosted service always does.
  if (!key && !(isDev(env) && /^http:/.test(base_url))) return { ok: false, code: 'AI_KEY_REQUIRED' };

  const now = new Date().toISOString();
  const connection: AiConnection = {
    kind: input.kind,
    base_url,
    model: input.model,
    data_location: input.data_location,
    dpa_confirmed_at: now,
    updated_at: now,
    key,
  };
  await env.KV.put(KEY, JSON.stringify(connection));
  return { ok: true, connection };
}

export async function removeConnection(kv: KVNamespace): Promise<void> {
  await kv.delete(KEY);
}
