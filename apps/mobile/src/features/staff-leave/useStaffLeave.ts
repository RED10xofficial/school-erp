import { callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import {
  getCoverClassMobile,
  getCoversMobile,
  getOwnLeaveMobile,
  type CoverClass,
  type CoverList,
  type OwnLeaveList,
} from '../../api/staff-leave';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';

export function useOwnLeave() {
  return useRefreshableQuery({
    queryKey: teacherKeys.ownLeave(),
    queryFn: () => callAuthed<OwnLeaveList>(getOwnLeaveMobile),
    staleTime: 0,
  });
}

/** Always read again: the office may choose a substitute minutes before the lesson. */
export function useCovers() {
  return useRefreshableQuery({
    queryKey: teacherKeys.covers(),
    queryFn: () => callAuthed<CoverList>(getCoversMobile),
    staleTime: 0,
  });
}

export function useCoverClass(divisionId: string) {
  return useRefreshableQuery({
    queryKey: teacherKeys.coverClass(divisionId),
    queryFn: () => callAuthed<CoverClass>((token) => getCoverClassMobile(token, divisionId)),
    staleTime: 0,
  });
}
