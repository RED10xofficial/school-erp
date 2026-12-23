import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { privacyApi, type DataRequestRow, type ErasurePreview } from '../lib/privacy-api';
import { ErasurePreviewSection } from './ErasurePreviewSection';

type Props = {
  row: DataRequestRow;
  onClose: () => void;
  /** The request is closed; `stale` when someone else had closed it first. */
  onClosed: (stale: boolean) => void;
};

/** F30/F31 — one request with the reply form. Only the erase button deletes anything, after a wait. */
export function DataRequestPanel({ row, onClose, onClosed }: Props) {
  const { t, i18n } = useTranslation();
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [preview, setPreview] = useState<ErasurePreview | null>(null);
  const [previewError, setPreviewError] = useState<'load' | 'guardian' | null>(null);
  const scheduled = row.erase_on != null;
  const open = row.status === 'open' && !scheduled;
  const canErase = open && row.type === 'erasure';
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' });

  const loadPreview = useCallback(async () => {
    setPreviewError(null);
    const res = await privacyApi.erasurePreview(row.id).catch(() => null);
    if (res?.ok) setPreview(res.body);
    else setPreviewError(res?.body.error?.code === 'NOT_PRIMARY_GUARDIAN' ? 'guardian' : 'load');
  }, [row.id]);

  useEffect(() => {
    if (canErase) void loadPreview();
  }, [canErase, loadPreview]);

  function hasReply() {
    if (reply.trim()) return true;
    setError(t('admin.dataRequests.replyRequired'));
    return false;
  }

  async function save(action: () => Promise<{ ok: boolean; status?: number }>) {
    setConfirming(false);
    setSaving(true);
    setError(null);
    const res = await action().catch(() => null);
    setSaving(false);
    if (res?.ok) onClosed(false);
    else if (res?.status === 409) onClosed(true);
    else setError(t('admin.dataRequests.error.save'));
  }

  function answer(outcome: 'done' | 'refused') {
    if (hasReply()) void save(() => privacyApi.answerRequest(row.id, outcome, reply.trim()));
  }

  return (
    <SidePanel
      title={`${t(`admin.dataRequests.type.${row.type}`)}: ${row.student_name}`}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          {open ? (
            <>
              <Button variant="secondary" disabled={saving} onClick={() => answer('refused')}>
                {t('admin.dataRequests.refuse')}
              </Button>
              <Button
                variant={canErase ? 'secondary' : 'default'}
                disabled={saving}
                onClick={() => answer('done')}
              >
                {t(canErase ? 'admin.erasure.closeOnly' : 'admin.dataRequests.done')}
              </Button>
              {canErase ? (
                <Button
                  variant="destructive"
                  disabled={saving || !preview}
                  onClick={() => hasReply() && setConfirming(true)}
                >
                  {t('admin.erasure.start')}
                </Button>
              ) : null}
            </>
          ) : scheduled && !row.erasing ? (
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => void save(() => privacyApi.stopErasure(row.id))}
            >
              {t('admin.erasure.stop')}
            </Button>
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
            <Link to={`/admin/students/${row.student_id}`} className="underline hover:text-primary">
              {row.student_name}
            </Link>
            , {row.class_name} {row.division_name}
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
              <dd>
                {t(
                  row.erased
                    ? 'admin.dataRequests.erased'
                    : scheduled
                      ? row.erasing
                        ? 'admin.dataRequests.erasing'
                        : 'admin.dataRequests.scheduled'
                      : `admin.dataRequests.status.${row.status}`,
                )}
              </dd>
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
              {t('admin.dataRequests.replyGiven', { date: date(row.replied_at ?? row.created_at) })}
            </h3>
            <p className="whitespace-pre-wrap break-words">{row.reply}</p>
          </section>
        ) : null}
        {scheduled ? (
          <p className="rounded-md bg-warning-muted p-3 text-warning">
            {t(row.erasing ? 'admin.erasure.running' : 'admin.erasure.waiting', { date: date(row.erase_on!) })}
          </p>
        ) : null}
        {canErase && preview ? <ErasurePreviewSection preview={preview} /> : null}
        {canErase && previewError ? (
          <ErrorState
            message={t(`admin.erasure.error.${previewError}`)}
            onRetry={previewError === 'load' ? () => void loadPreview() : undefined}
          />
        ) : null}
        {error && !open ? <ErrorState message={error} /> : null}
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
      {confirming && preview ? (
        <Modal title={t('admin.erasure.confirm.title', { name: row.student_name })} onClose={() => setConfirming(false)}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p>{t('admin.erasure.confirm.left')}</p>
            <p>{t('admin.erasure.confirm.body', { date: date(preview.erase_on) })}</p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                {t('admin.erasure.confirm.back')}
              </Button>
              <Button
                variant="destructive"
                onClick={() => void save(() => privacyApi.scheduleErasure(row.id, reply.trim()))}
              >
                {t('admin.erasure.confirm.save')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </SidePanel>
  );
}
