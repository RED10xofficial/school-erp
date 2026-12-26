const BULK_MAX = 100;

type Waiting = { key: string; resolve: (value: string | null) => void; reject: (err: unknown) => void };

/**
 * Request-scoped read cache for the KV binding.
 *
 * The KV stores resolve lists and ownership by reading the same keys many times per request
 * (teaching assignments, roster lists, teacher lookups). This wrapper dedupes those reads so each
 * key is fetched at most once per request. Writes and deletes update the cache, so a request
 * always sees its own changes. The cache lives only for one request and is then garbage collected.
 *
 * Reads asked for at the same time also go out together, as bulk reads of up to 100 keys. A Worker
 * may make about 1,000 KV operations for one request and a bulk read counts as one. Each key is
 * still billed. So read many records with `Promise.all`, not with `await` inside a loop.
 */
export function withRequestCache(kv: KVNamespace): KVNamespace {
  const cache = new Map<string, Promise<string | null>>();
  let queue: Waiting[] = [];

  // ponytail: a bulk read fails above 25 MB; records here are small, so no smaller retry.
  const readTogether = async (batch: Waiting[]) => {
    try {
      const keys = [...new Set(batch.map((w) => w.key))];
      const found =
        keys.length === 1 ? new Map([[keys[0]!, await kv.get(keys[0]!)]]) : await kv.get(keys);
      for (const { key, resolve } of batch) resolve(found.get(key) ?? null);
    } catch (err) {
      for (const { reject } of batch) reject(err);
    }
  };

  const flush = () => {
    const waiting = queue;
    queue = [];
    for (let i = 0; i < waiting.length; i += BULK_MAX) void readTogether(waiting.slice(i, i + BULK_MAX));
  };

  /** Waits until everything now running has asked for its keys. */
  const enqueue = (key: string) =>
    new Promise<string | null>((resolve, reject) => {
      if (queue.push({ key, resolve, reject }) === 1) setTimeout(flush, 0);
    });

  const get = (key: string, options?: unknown) => {
    // `{ type: 'text' }` asks for a fresh read: not cached, but still sent with the others.
    const asked = options as { type?: string; cacheTtl?: number } | undefined;
    if (!Array.isArray(key) && asked?.type === 'text' && asked.cacheTtl === undefined) return enqueue(key);
    // Only plain text reads are cached; other typed reads (json, stream) pass through.
    if (Array.isArray(key) || (options !== undefined && options !== 'text')) {
      return (kv.get as (k: string, o: unknown) => Promise<unknown>)(key, options);
    }
    let hit = cache.get(key);
    if (!hit) {
      hit = enqueue(key);
      cache.set(key, hit);
      hit.catch(() => cache.delete(key));
    }
    return hit;
  };

  const put = async (key: string, value: unknown, options?: KVNamespacePutOptions) => {
    cache.delete(key);
    await (kv.put as (k: string, v: unknown, o?: KVNamespacePutOptions) => Promise<void>)(
      key,
      value,
      options,
    );
    if (typeof value === 'string') cache.set(key, Promise.resolve(value));
  };

  const del = async (key: string) => {
    cache.delete(key);
    await kv.delete(key);
    cache.set(key, Promise.resolve(null));
  };

  return new Proxy(kv, {
    get(target, prop) {
      if (prop === 'get') return get;
      if (prop === 'put') return put;
      if (prop === 'delete') return del;
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  });
}
