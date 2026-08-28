import { useCallback, useEffect, useRef, useState } from 'react';

import { readCache, writeCache, CACHE_STALE_MS } from '../lib/screen-cache';

type UseCachedFetchOptions<T> = {
  cacheKey: string;
  fetcher: () => Promise<T>;
  staleMs?: number;
  /** When false (hidden keep-alive tab), skip fetch until active. */
  active?: boolean;
  enabled?: boolean;
};

type UseCachedFetchResult<T> = {
  data: T | undefined;
  /** True only when no cached data exists yet. */
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
  setData: React.Dispatch<React.SetStateAction<T | undefined>>;
};

export function useCachedFetch<T>({
  cacheKey,
  fetcher,
  staleMs = CACHE_STALE_MS.readHeavy,
  active = true,
  enabled = true,
}: UseCachedFetchOptions<T>): UseCachedFetchResult<T> {
  const cached = readCache<T>(cacheKey);
  const [data, setData] = useState<T | undefined>(() => cached?.data);
  const [loading, setLoading] = useState(() => !cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const runFetch = useCallback(
    async (background: boolean) => {
      if (!background) setLoading(true);
      try {
        const result = await fetcherRef.current();
        writeCache(cacheKey, result);
        setData(result);
        setError(null);
      } catch {
        if (!background && !readCache<T>(cacheKey)) {
          setError('load_failed');
        }
      } finally {
        if (!background) setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheKey],
  );

  useEffect(() => {
    if (!enabled || !active) return;

    const hit = readCache<T>(cacheKey);
    if (hit) {
      setData(hit.data);
      setLoading(false);
      if (Date.now() - hit.fetchedAt > staleMs) {
        void runFetch(true);
      }
      return;
    }

    void runFetch(false);
  }, [active, cacheKey, enabled, runFetch, staleMs]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    void runFetch(true);
  }, [runFetch]);

  return { data, loading, refreshing, error, refresh, setData };
}
