import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import {
  listLinkedContactAnnouncementsMobile,
  type AnnouncementTypeFilter,
  type LinkedContactAnnouncementPage,
} from './announcements';
import { callConsented, type Consented } from './http';
import { parentKeys } from './query-keys';

const PAGE_SIZE = 20;

/**
 * F21 parent inbox: newest-first pages filtered by type and keyword on the server.
 * Previous results stay on screen while a new filter loads, so typing never flashes a spinner.
 */
export function useParentInbox(studentId: string, type: AnnouncementTypeFilter, q: string) {
  const query = useInfiniteQuery({
    queryKey: parentKeys.announcementsInbox(studentId, type, q),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      callConsented<LinkedContactAnnouncementPage>((token) =>
        listLinkedContactAnnouncementsMobile(token, { q, type, cursor: pageParam, limit: PAGE_SIZE }),
      ),
    getNextPageParam: (last: Consented<LinkedContactAnnouncementPage>) =>
      last.frozen ? undefined : (last.data.next_cursor ?? undefined),
    placeholderData: keepPreviousData,
  });

  const [refreshing, setRefreshing] = useState(false);
  const { refetch, fetchNextPage } = query;
  const refresh = useCallback(() => {
    setRefreshing(true);
    void refetch().finally(() => setRefreshing(false));
  }, [refetch]);
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage]);

  const pages = query.data?.pages ?? [];
  const frozen = pages.some((page) => page.frozen);
  // Pages use an offset cursor: a notice posted mid-scroll shifts the list by one, so the
  // next page can repeat the last item already shown. Keep the first copy of each id.
  const seen = new Set<string>();
  const items = frozen
    ? []
    : pages
        .flatMap((page) => (page.frozen ? [] : page.data.data))
        .filter((item) => {
          if (seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        });
  const first = pages[0];
  const total = first && !first.frozen ? (first.data.total ?? items.length) : 0;

  return {
    items,
    total,
    frozen,
    loading: query.isPending && query.fetchStatus !== 'idle',
    error: query.isError && query.data === undefined,
    /** A new filter/search is loading while the previous results are still shown. */
    updating: query.isPlaceholderData,
    refreshing,
    refresh,
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    loadMore,
  };
}
