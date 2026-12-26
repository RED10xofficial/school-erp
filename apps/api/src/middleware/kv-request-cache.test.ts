import { describe, expect, it } from 'vitest';
import { withRequestCache } from './kv-request-cache';

function bulkKv() {
  const store = new Map<string, string>();
  const calls: Array<string | string[]> = [];
  const kv = {
    async get(key: string | string[]) {
      calls.push(key);
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
  return { store, calls, kv: kv as unknown as KVNamespace };
}

describe('request cache bulk reads', () => {
  it('sends reads asked for together as bulk reads of up to 100 keys', async () => {
    const { store, calls, kv } = bulkKv();
    const keys = Array.from({ length: 205 }, (_, i) => `k${i}`);
    for (const k of keys) store.set(k, `v-${k}`);
    const cached = withRequestCache(kv);

    const values = await Promise.all(keys.map((k) => cached.get(k)));

    expect(values).toEqual(keys.map((k) => `v-${k}`));
    expect(calls.map((c) => (c as string[]).length)).toEqual([100, 100, 5]);
  });

  it('groups the next step of parallel chains, reads each key once and gives null when missing', async () => {
    const { store, calls, kv } = bulkKv();
    store.set('a', 'b').set('c', 'd');
    const cached = withRequestCache(kv);

    const follow = async (key: string) => cached.get((await cached.get(key))!);
    const values = await Promise.all([follow('a'), follow('c'), cached.get('a')]);

    expect(values).toEqual([null, null, 'b']);
    expect(calls).toEqual([['a', 'c'], ['b', 'd']]);
  });

  it('reads one key on its own and sees its own writes', async () => {
    const { calls, kv } = bulkKv();
    const cached = withRequestCache(kv);

    expect(await cached.get('a')).toBeNull();
    await cached.put('a', '1');
    expect(await cached.get('a')).toBe('1');
    await cached.delete('a');
    expect(await cached.get('a')).toBeNull();
    expect(calls).toEqual(['a']);
  });

  it('sends fresh text reads in the same bulk call, without caching them', async () => {
    const { store, calls, kv } = bulkKv();
    store.set('a', '1').set('b', '2');
    const cached = withRequestCache(kv);
    const fresh = () => cached.get('a', { type: 'text' });

    expect(await Promise.all([fresh(), cached.get('b'), cached.get('a')])).toEqual(['1', '2', '1']);
    store.set('a', '3');
    expect(await fresh()).toBe('3');
    expect(calls).toEqual([['a', 'b'], 'a']);
  });

  it('fails every waiting read when the bulk read fails, and tries again afterwards', async () => {
    let broken = true;
    const cached = withRequestCache({
      async get(keys: string[]) {
        if (broken) throw new Error('down');
        return new Map(keys.map((k) => [k, k]));
      },
    } as unknown as KVNamespace);

    const both = () => Promise.all([cached.get('a'), cached.get('b')]);
    await expect(both()).rejects.toThrow('down');
    broken = false;
    expect(await both()).toEqual(['a', 'b']);
  });
});
