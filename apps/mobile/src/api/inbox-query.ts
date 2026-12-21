export type AnnouncementTypeFilter = 'all' | 'general' | 'marks';

export type ParentInboxParams = {
  q?: string;
  type?: AnnouncementTypeFilter;
  cursor?: string | null;
  limit?: number;
};

/** F21 — request path for the parent inbox; omits defaults so the plain path stays cacheable. */
export function parentInboxPath(params: ParentInboxParams = {}): string {
  const query = new URLSearchParams();
  const q = params.q?.trim();
  if (q) query.set('q', q);
  if (params.type && params.type !== 'all') query.set('type', params.type);
  if (params.cursor) query.set('cursor', params.cursor);
  if (params.limit) query.set('limit', String(params.limit));
  const suffix = query.toString();
  return `/v1/linked-contact/announcements${suffix ? `?${suffix}` : ''}`;
}
