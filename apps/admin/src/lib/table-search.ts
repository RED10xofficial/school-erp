/** Client-side table filter — substring match, case-insensitive. */
export function normalizeTableSearchQuery(raw: string): string {
  return raw.trim().toLowerCase();
}

export function matchesTableSearch(
  query: string,
  ...fields: (string | null | undefined)[]
): boolean {
  const q = normalizeTableSearchQuery(query);
  if (!q) return true;
  return fields.some((field) => (field ?? '').toLowerCase().includes(q));
}
