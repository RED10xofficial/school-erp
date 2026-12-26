import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkBaseUrl, connectionKey, getConnection, publicConnection, saveConnection } from './connection';
import { aiNoticeVersion } from './consent-store';
import { aiProvider } from './provider';

function memoryKv() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

function env(ENVIRONMENT: 'dev' | 'production' = 'production', AI_KEY_SECRET: string | undefined = 'a-long-server-secret') {
  const kv = memoryKv();
  return { ENVIRONMENT, AI_KEY_SECRET, KV: kv as unknown as KVNamespace, store: kv.store };
}

const INPUT = {
  kind: 'anthropic' as const,
  base_url: 'https://api.anthropic.com/',
  model: 'claude-opus-5-6',
  data_location: 'United States',
  api_key: 'sk-test-secret-value',
};

afterEach(() => vi.unstubAllGlobals());

describe('F61 — connecting an AI service', () => {
  it('stores the key encrypted and never shows it', async () => {
    const e = env();
    const saved = await saveConnection(e, INPUT);
    if (!saved.ok) throw new Error(saved.code);
    expect(e.store.get('ai:connection')).not.toContain('sk-test');
    expect(JSON.stringify(publicConnection(saved.connection))).not.toContain(saved.connection.key!.data);
    expect(await connectionKey(e, saved.connection)).toBe('sk-test-secret-value');
    expect(await connectionKey({ ...e, AI_KEY_SECRET: 'another-server-secret' }, saved.connection)).toBeNull();
  });

  it('refuses to store a key without a server secret outside local development', async () => {
    expect(await saveConnection(env('production', ''), INPUT)).toEqual({ ok: false, code: 'AI_KEY_SECRET_MISSING' });
  });

  it('accepts only public https addresses in production', () => {
    for (const url of [
      'http://api.example.com',
      'https://localhost',
      'https://127.0.0.1',
      'https://10.0.0.4/v1',
      'https://[::1]',
      'https://ai.internal',
      'https://user:pass@api.example.com',
      'https://api.example.com/?key=1',
      'not a url',
    ]) {
      expect(checkBaseUrl({ ENVIRONMENT: 'production' }, url), url).toBeNull();
    }
    expect(checkBaseUrl({ ENVIRONMENT: 'production' }, 'https://api.example.com/v1/')).toBe('https://api.example.com/v1');
    expect(checkBaseUrl({ ENVIRONMENT: 'dev' }, 'http://localhost:11434/v1')).toBe('http://localhost:11434/v1');
  });

  it('never carries a stored key to another host', async () => {
    const e = env();
    await saveConnection(e, INPUT);
    const rest = { ...INPUT, api_key: undefined };
    expect((await saveConnection(e, rest)).ok).toBe(true);
    expect(await saveConnection(e, { ...rest, base_url: 'https://other.example.com' })).toEqual({
      ok: false,
      code: 'AI_KEY_REQUIRED',
    });
  });

  it('asks guardians again when the recipient changes', async () => {
    const e = env();
    expect(await aiNoticeVersion(e.KV)).toBe('2');
    await saveConnection(e, INPUT);
    expect(await aiNoticeVersion(e.KV)).toBe('2:api.anthropic.com');
  });

  it('calls each kind of service without following redirects', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Response.json(
        url.endsWith('/v1/messages')
          ? { content: [{ type: 'thinking' }, { type: 'text', text: 'From Claude' }] }
          : { choices: [{ message: { content: 'From another' } }] },
      );
    });
    const e = env();
    const ask = async () => aiProvider(e, await getConnection(e.KV))!.write!('system', 'request');

    await saveConnection(e, INPUT);
    expect(await ask()).toBe('From Claude');
    await saveConnection(e, { ...INPUT, kind: 'openai', base_url: 'https://api.example.com/v1' });
    expect(await ask()).toBe('From another');

    expect(calls.map((c) => c.url)).toEqual([
      'https://api.anthropic.com/v1/messages',
      'https://api.example.com/v1/chat/completions',
    ]);
    expect(calls.every((c) => c.init.redirect === 'manual')).toBe(true);
  });
});
