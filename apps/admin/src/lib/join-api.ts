import { request } from './request';

export type JoinRow = {
  contact_id: string;
  name: string;
  children: string[];
  state: 'using' | 'code' | 'new';
  code_until: string | null;
  staff: boolean;
};

export const joinApi = {
  list: (divisionId: string) =>
    request<{ class_label: string; rows: JoinRow[] }>(
      `/v1/admin/join-codes?division_id=${encodeURIComponent(divisionId)}`,
    ),
  make: (divisionId: string, contactIds: string[]) =>
    request<{ html: string }>('/v1/admin/join-codes', 'POST', { division_id: divisionId, contact_ids: contactIds }),
};
