import { listCertificatesMobile, type CertificatesView } from '../../api/certificates';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';

export function useCertificates() {
  return useRefreshableQuery({
    queryKey: parentKeys.certificates(),
    queryFn: () => callAuthed<CertificatesView>(listCertificatesMobile),
  });
}

/** Resolves once the list on screen is up to date. */
export const reloadCertificates = () => queryClient.invalidateQueries({ queryKey: parentKeys.certificates() });
