import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { privacyApi, type DataRequestRow } from '../lib/privacy-api';

type Props = {
  row: DataRequestRow;
  onClose: () => void;
  /** The request is closed; `stale` when someone else had closed it first. */
  onClosed: (stale: boolean) => void;
};

/** F30 — one request with the reply form. Answering records the reply; it changes no other data. */
export function DataRequestPanel({ row, onClose, onClosed }: Props) {
  const { t, i18n } = useTranslation();
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const open = row.status === 'open';
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' });

  async function answer(outcome: 'done' | 'refused') {
    if (!reply.trim()) {
      setError(t('admin.dataRequests.replyRequired'));
      return;
    }
    setSaving(true);
    setError(null);
    const res = await privacyApi.answerRequest(row.id, outcome, reply.trim()).catch(() => null);
    setSaving(false);
    if (res?.ok) onClosed(false);
    else if (res?.status === 409) onClosed(true);
    else setError(t('admin.dataRequests.error.save'));
  }

  return (
    <SidePanel
      title={`${t(`admin.dataRequests.type.${row.type}`)}: ${row.student_name}`}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          {open ? (
            <>
              <Button variant="secondary" disabled={saving} onClick={() => void answer('refused')}>
                {t('admin.dataRequests.refuse')}
              </Button>
              <Button disabled={saving} onClick={() => void answer('done')}>
                {t('admin.dataRequests.done')}
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={onClose}>
              {t('admin.dataRequests.close')}
            </Button>
          )}
        </SidePanelFooter>
      }
    >
      <div className="flex flex-col gap-5 text-sm text-text">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-muted-foreground">{t('admin.dataRequests.col.student')}</dt>
          <dd>
            {row.student_name}, {row.class_name} {row.division_name}
          </dd>
          <dt className="text-muted-foreground">{t('admin.dataRequests.col.guardian')}</dt>
          <dd className="break-words">
            {row.guardian ? [row.guardian.name, row.guardian.phone, row.guardian.email].filter(Boolean).join(', ') : '—'}
          </dd>
          <dt className="text-muted-foreground">{t('admin.dataRequests.col.sent')}</dt>
          <dd>{date(row.created_at)}</dd>
          {open ? (
            <>
              <dt className="text-muted-foreground">{t('admin.dataRequests.col.due')}</dt>
              <dd>{date(row.due_at)}</dd>
            </>
          ) : (
            <>
              <dt className="text-muted-foreground">{t('admin.dataRequests.col.status')}</dt>
              <dd>{t(`admin.dataRequests.status.${row.status}`)}</dd>
            </>
          )}
        </dl>
        <section className="flex flex-col gap-1">
          <h3 className="font-medium">{t('admin.dataRequests.details')}</h3>
          <p className="whitespace-pre-wrap break-words">{row.details || t('admin.dataRequests.noDetails')}</p>
        </section>
        {row.reply ? (
          <section className="flex flex-col gap-1">
            <h3 className="font-medium">
              {t('admin.dataRequests.replyGiven', { date: date(row.closed_at ?? row.created_at) })}
            </h3>
            <p className="whitespace-pre-wrap break-words">{row.reply}</p>
          </section>
        ) : null}
        {open ? (
          <>
            <p className="rounded-md bg-surface-sunken p-3">{t(`admin.dataRequests.help.${row.type}`)}</p>
            <label className="grid gap-2">
              <span className="font-medium">{t('admin.dataRequests.replyLabel')}</span>
              <textarea
                className="min-h-28 rounded-md border border-input bg-background px-3 py-2"
                value={reply}
                maxLength={1000}
                onChange={(event) => {
                  setReply(event.target.value);
                  setError(null);
                }}
              />
            </label>
            {error ? <ErrorState message={error} /> : null}
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}
