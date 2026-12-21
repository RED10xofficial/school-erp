/**
 * Request-scoped read cache for the KV binding.
 *
 * The KV stores resolve lists and ownership by reading the same keys many times per request
 * (teaching assignments, roster lists, teacher lookups). This wrapper dedupes those reads so each
 * key is fetched at most once per request. Writes and deletes update the cache, so a request
 * always sees its own changes. The cache lives only for one request and is then garbage collected.
 */
export function withRequestCache(kv: KVNamespace): KVNamespace {
  const cache = new Map<string, Promise<string | null>>();

  const get = (key: string, options?: unknown) => {
    // Only plain text reads are cached; typed reads (json, stream, metadata) pass through.
    if (options !== undefined && options !== 'text') {
      return (kv.get as (k: string, o: unknown) => Promise<unknown>)(key, options);
    }
    let hit = cache.get(key);
    if (!hit) {
      hit = kv.get(key);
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
