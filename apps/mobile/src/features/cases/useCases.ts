import { listCasesMobile, type OwnCases } from '../../api/cases';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys, teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';

export type CasesRole = 'parent' | 'teacher';

const keyOf = (role: CasesRole) => (role === 'teacher' ? teacherKeys.cases() : parentKeys.cases());

export function useCases(role: CasesRole) {
  return useRefreshableQuery({ queryKey: keyOf(role), queryFn: () => callAuthed<OwnCases>(listCasesMobile) });
}

/** Resolves once the list on screen is up to date. */
export const reloadCases = (role: CasesRole) => queryClient.invalidateQueries({ queryKey: keyOf(role) });
