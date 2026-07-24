export type SortDirection = 'asc' | 'desc';

export function toggleSortDirection(current: SortDirection): SortDirection {
  return current === 'asc' ? 'desc' : 'asc';
}

export function compareSortValues(a: string, b: string, direction: SortDirection): number {
  const cmp = a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
  return direction === 'asc' ? cmp : -cmp;
}

export function sortTableRows<T>(
  rows: T[],
  sortKey: string | null,
  direction: SortDirection,
  getValue: (row: T, key: string) => string,
): T[] {
  if (!sortKey) return rows;
  return [...rows].sort((a, b) =>
    compareSortValues(getValue(a, sortKey), getValue(b, sortKey), direction),
  );
}
