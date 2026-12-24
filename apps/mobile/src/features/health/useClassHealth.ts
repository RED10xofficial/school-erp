import { getClassHealthMobile, type ClassHealthRow } from '../../api/child-health';
import { ApiError, callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';

/** `null` for a teacher who is not a class teacher: only the class teacher sees health details. */
export function useClassHealth() {
  return useRefreshableQuery({
    queryKey: teacherKeys.health(),
    queryFn: async () => {
      try {
        return (await callAuthed<{ data: ClassHealthRow[] }>(getClassHealthMobile)).data;
      } catch (e) {
        if (e instanceof ApiError && e.code === 'NO_CLASS_TEACHER') return null;
        throw e;
      }
    },
    staleTime: 0,
  });
}
