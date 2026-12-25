import { listLinkedContactCalendarEventsMobile, type CalendarEvent } from '../../api/calendar';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';

export function useChildCalendar(studentId: string) {
  return useRefreshableQuery({
    queryKey: parentKeys.calendar(studentId),
    queryFn: async () =>
      (await callAuthed<{ data?: CalendarEvent[] }>(listLinkedContactCalendarEventsMobile)).data ?? [],
  });
}

/** Resolves once the calendar on screen is up to date. */
export const reloadCalendar = (studentId: string) =>
  queryClient.invalidateQueries({ queryKey: parentKeys.calendar(studentId) });
