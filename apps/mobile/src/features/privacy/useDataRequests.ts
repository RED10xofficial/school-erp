import { listDataRequestsMobile, type DataRequestsView } from '../../api/data-requests';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';

export function useDataRequests() {
  return useRefreshableQuery({
    queryKey: parentKeys.dataRequests(),
    queryFn: () => callAuthed<DataRequestsView>(listDataRequestsMobile),
  });
}

/** Resolves once the list on screen is up to date. */
export const reloadDataRequests = () => queryClient.invalidateQueries({ queryKey: parentKeys.dataRequests() });
