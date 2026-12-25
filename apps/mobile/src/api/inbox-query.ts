export const INBOX_KINDS = ['news', 'marks', 'homework', 'attendance', 'bus', 'fees', 'events', 'messages'] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];
export type InboxFilter = InboxKind | 'all';

export type ParentInboxParams = {
  q?: string;
  kind?: InboxFilter;
  cursor?: string | null;
  limit?: number;
};

/** F48 — request path for the parent inbox; omits defaults so the plain path stays cacheable. */
export function parentInboxPath(params: ParentInboxParams = {}): string {
  const query = new URLSearchParams();
  const q = params.q?.trim();
  if (q) query.set('q', q);
  if (params.kind && params.kind !== 'all') query.set('kind', params.kind);
  if (params.cursor) query.set('cursor', params.cursor);
  if (params.limit) query.set('limit', String(params.limit));
  const suffix = query.toString();
  return `/v1/linked-contact/inbox${suffix ? `?${suffix}` : ''}`;
}
