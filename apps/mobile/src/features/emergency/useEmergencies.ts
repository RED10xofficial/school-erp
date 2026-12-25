import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { listEmergenciesMobile, type EmergencyMessage } from '../../api/emergency';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';

const KEY = ['emergency'];
const LOOK_AGAIN_MS = 60_000;

export const refreshEmergencies = () => queryClient.invalidateQueries({ queryKey: KEY });

/** Asked every minute as well, because an alert does not reach every phone. */
export function useEmergencies(): EmergencyMessage[] {
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => callAuthed<{ data: EmergencyMessage[] }>(listEmergenciesMobile),
    refetchInterval: LOOK_AGAIN_MS,
    staleTime: 0,
  });
  return query.data?.data ?? [];
}

export function useEmergencyText() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'ml' ? 'ml' : 'en';
  return ({ state, text, sent_at }: EmergencyMessage) => ({
    title: t(`emergency.title.${state}`),
    body: text[language] || text.en || text.ml,
    sent: t('emergency.sent', {
      when: new Date(sent_at).toLocaleString(language === 'ml' ? 'ml-IN' : 'en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    }),
  });
}
