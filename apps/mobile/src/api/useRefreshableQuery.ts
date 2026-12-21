import { useQuery, type QueryKey, type UseQueryOptions } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

type Options<T> = Pick<UseQueryOptions<T, Error, T, QueryKey>, 'queryKey' | 'queryFn' | 'enabled' | 'staleTime'>;

/**
 * Screen-shaped query: `loading` only before the first data, `error` only when there is
 * nothing to show, and `refreshing` only for a user pull — background refetches stay silent.
 */
export function useRefreshableQuery<T>(options: Options<T>) {
  const query = useQuery(options);
  const [refreshing, setRefreshing] = useState(false);
  const { refetch } = query;

  const refresh = useCallback(() => {
    setRefreshing(true);
    void refetch().finally(() => setRefreshing(false));
  }, [refetch]);

  return {
    data: query.data,
    loading: query.isPending && query.fetchStatus !== 'idle',
    error: query.isError && query.data === undefined,
    refreshing,
    refresh,
  };
}
