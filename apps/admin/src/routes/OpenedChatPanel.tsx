import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../components/ErrorState';
import { SidePanel } from '../components/SidePanel';
import { formatAnnouncementWhen } from '../lib/announcements-display';
import { safetyApi, type ReadMessage } from '../lib/safety-api';
import { ChatMessages } from './ChatMessages';

/** F46 — the messages of an opened chat, to read only. */
export function OpenedChatPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [chat, setChat] = useState<{ ends_at: string; more: boolean; data: ReadMessage[] } | null>(null);
  const [error, setError] = useState<'load' | 'ended' | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await safetyApi.read(id);
    if (res.ok) setChat(res.body);
    else setError(res.status === 410 ? 'ended' : 'load');
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SidePanel title={t('admin.safety.access.chat')} onClose={onClose}>
      {error ? (
        <ErrorState
          message={t(`admin.safety.error.${error}`)}
          onRetry={error === 'load' ? () => void load() : undefined}
        />
      ) : null}
      {chat ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {t('admin.safety.access.until', { time: formatAnnouncementWhen(chat.ends_at, i18n.language) })}
          </p>
          {chat.more ? <p className="text-sm text-muted-foreground">{t('admin.safety.access.more')}</p> : null}
          <ChatMessages messages={chat.data} />
        </div>
      ) : null}
    </SidePanel>
  );
}
