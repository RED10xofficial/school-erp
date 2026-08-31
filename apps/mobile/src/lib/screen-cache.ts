type CacheEntry<T> = {
  data: T;
  fetchedAt: number;
};

const store = new Map<string, CacheEntry<unknown>>();

export const CACHE_STALE_MS = {
  readHeavy: 2 * 60 * 1000,
  chat: 30 * 1000,
} as const;

export function parentCacheKey(screen: string, studentId: string | undefined) {
  return `parent:${studentId ?? 'none'}:${screen}`;
}

export function teacherCacheKey(screen: string, divisionId?: string) {
  return `teacher:${divisionId ?? 'default'}:${screen}`;
}

export function readCache<T>(key: string): CacheEntry<T> | null {
  const entry = store.get(key);
  if (!entry) return null;
  return entry as CacheEntry<T>;
}

export function writeCache<T>(key: string, data: T) {
  store.set(key, { data, fetchedAt: Date.now() });
}

export function isCacheStale(key: string, staleMs: number) {
  const entry = readCache(key);
  if (!entry) return true;
  return Date.now() - entry.fetchedAt > staleMs;
}

/** Drop cached parent data — all children or one student scope. */
export function invalidateParentCache(studentId?: string) {
  const prefix = studentId ? `parent:${studentId}:` : 'parent:';
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export function deleteCache(key: string) {
  store.delete(key);
}

export function clearScreenCache() {
  store.clear();
}
