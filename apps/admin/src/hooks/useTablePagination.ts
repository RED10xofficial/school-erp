import { useEffect, useMemo, useState } from 'react';

export const DEFAULT_TABLE_PAGE_SIZE = 10;

export function useTablePagination<T>(
  items: T[],
  pageSize = DEFAULT_TABLE_PAGE_SIZE,
  ...resetDeps: unknown[]
) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, resetDeps);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, pageSize, safePage]);

  const rangeFrom = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeTo = Math.min(safePage * pageSize, totalItems);

  return {
    page: safePage,
    setPage,
    pageItems,
    totalItems,
    totalPages,
    pageSize,
    rangeFrom,
    rangeTo,
    showPagination: totalItems > pageSize,
  };
}
