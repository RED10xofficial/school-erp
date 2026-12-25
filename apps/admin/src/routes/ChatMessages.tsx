import { useTranslation } from 'react-i18next';
import { FileList } from '../components/FileList';
import { formatAnnouncementWhen } from '../lib/announcements-display';
import type { ReadMessage } from '../lib/safety-api';

/** Chat messages as plain text, oldest first, with the reported one marked. */
export function ChatMessages({ messages }: { messages: (ReadMessage & { reported?: boolean })[] }) {
  const { t, i18n } = useTranslation();
  return (
    <ol className="flex flex-col gap-2">
      {messages.map((m) => (
        <li
          key={m.id}
          className={
            m.reported
              ? 'rounded-md border border-error/40 bg-error-muted p-3 text-sm text-text'
              : 'rounded-md bg-surface-sunken p-3 text-sm text-text'
          }
        >
          <p className="text-muted-foreground">
            {[m.name ?? t('admin.safety.unknown'), t(`admin.safety.role.${m.role}`), formatAnnouncementWhen(m.created_at, i18n.language)].join(' · ')}
          </p>
          {m.reported ? <p className="font-medium text-error">{t('admin.safety.reported')}</p> : null}
          {m.body ? <p className="whitespace-pre-wrap break-words">{m.body}</p> : null}
          <FileList files={m.files} />
        </li>
      ))}
    </ol>
  );
}
