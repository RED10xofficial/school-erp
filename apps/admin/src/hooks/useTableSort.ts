import { useCallback, useState } from 'react';
import { type SortDirection, toggleSortDirection } from '../lib/table-sort';

type SortState<K extends string> = {
  key: K;
  direction: SortDirection;
};

export function useTableSort<K extends string>(defaultKey: K, defaultDirection: SortDirection = 'asc') {
  const [sort, setSort] = useState<SortState<K>>({ key: defaultKey, direction: defaultDirection });

  const toggleSort = useCallback((key: K) => {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: toggleSortDirection(prev.direction) }
        : { key, direction: 'asc' },
    );
  }, []);

  const resetSort = useCallback(() => {
    setSort({ key: defaultKey, direction: defaultDirection });
  }, [defaultDirection, defaultKey]);

  return {
    sortKey: sort.key,
    sortDirection: sort.direction,
    toggleSort,
    resetSort,
  };
}
