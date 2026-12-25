import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { safetyApi, type CaseAction, type CaseDetail } from '../lib/safety-api';
import type { ChosenChat } from './ChatAccessTab';
import { ChatMessages } from './ChatMessages';

type Props = {
  id: string;
  onClose: () => void;
  onChanged: () => void;
  /** Only for the principal. */
  onOpenChat?: (chat: ChosenChat) => void;
};

/** F46 — one case. Opening it is recorded by the API. */
export function CasePanel({ id, onClose, onChanged, onOpenChat }: Props) {
  const { t, i18n } = useTranslation();
  const [row, setRow] = useState<CaseDetail | null>(null);
  const [error, setError] = useState<'load' | 'save' | 'reply' | 'changed' | null>(null);
  const [reply, setReply] = useState('');
  const [saving, setSaving] = useState(false);
  const open = row?.status === 'new' || row?.status === 'handling';
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' });

  const load = useCallback(async () => {
    setError(null);
    const res = await safetyApi.one(id);
    if (res.ok) setRow(res.body);
    else setError('load');
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(input: CaseAction) {
    if (input.action === 'answer' && !input.reply) return setError('reply');
    setSaving(true);
    setError(null);
    const res = await safetyApi.act(id, input);
    setSaving(false);
    if (!res.ok) {
      setError(res.status === 409 || res.status === 404 ? 'changed' : 'save');
      if (res.status === 409 || res.status === 404) onChanged();
      return;
    }
    onChanged();
    if (input.action === 'handle') setRow((prev) => prev && { ...prev, status: res.body.status });
    else onClose();
  }

  return (
    <SidePanel
      title={row ? `${t(`cases.topic.${row.kind}.${row.topic}`)}: ${row.student_name}` : t('admin.safety.title')}
      onClose={onClose}
      footer={
        open ? (
          <div className="flex flex-col gap-3">
            {error && error !== 'load' ? <ErrorState message={t(`admin.safety.error.${error}`)} /> : null}
            <SidePanelFooter>
              {row.principal_only ? null : (
                <Button variant="secondary" disabled={saving} onClick={() => void act({ action: 'to_principal' })}>
                  {t('admin.safety.toPrincipal')}
                </Button>
              )}
              {row.status === 'new' ? (
                <Button variant="secondary" disabled={saving} onClick={() => void act({ action: 'handle' })}>
                  {t('admin.safety.handle')}
                </Button>
              ) : null}
              <Button disabled={saving} onClick={() => void act({ action: 'answer', reply: reply.trim() })}>
                {t('admin.safety.answer')}
              </Button>
            </SidePanelFooter>
          </div>
        ) : undefined
      }
    >
      {error === 'load' ? <ErrorState message={t('admin.safety.error.load')} onRetry={() => void load()} /> : null}
      {row ? (
        <div className="flex flex-col gap-5 text-sm text-text">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-muted-foreground">{t('admin.safety.col.student')}</dt>
            <dd>
              {row.student_name}, {row.class_label}
            </dd>
            <dt className="text-muted-foreground">{t('admin.safety.from')}</dt>
            <dd className="break-words">
              {row.from.name ?? t('admin.safety.unknown')}, {t(`admin.safety.role.${row.from.role}`)}
              {row.from.phone ? (
                <>
                  {', '}
                  <a className="text-primary underline" href={`tel:${row.from.phone}`}>
                    {row.from.phone}
                  </a>
                </>
              ) : null}
            </dd>
            <dt className="text-muted-foreground">{t('admin.safety.col.sent')}</dt>
            <dd>{date(row.created_at)}</dd>
            <dt className="text-muted-foreground">{t(open ? 'admin.safety.col.due' : 'admin.safety.col.status')}</dt>
            <dd>{open ? date(row.due_at) : t(`cases.status.${row.status}`)}</dd>
          </dl>
          <p className="rounded-md bg-surface-sunken p-3">{t('admin.safety.confidential')}</p>
          {row.principal_only || row.topic === 'unsafe' || row.topic === 'safety' ? (
            <p className="rounded-md bg-warning-muted p-3 text-warning">{t('admin.safety.law')}</p>
          ) : null}
          {row.details ? (
            <section className="flex flex-col gap-1">
              <h3 className="font-medium">{t('admin.safety.details')}</h3>
              <p className="whitespace-pre-wrap break-words">{row.details}</p>
            </section>
          ) : null}
          {row.report ? (
            <section className="flex flex-col gap-2">
              <h3 className="font-medium">{t('admin.safety.messages', { subject: row.report.subject_name })}</h3>
              <ChatMessages messages={row.report.messages} />
              <p className="text-muted-foreground">{t('admin.safety.messagesHint')}</p>
              {onOpenChat ? (
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      onOpenChat({
                        thread_id: row.report!.thread_id,
                        label: `${row.student_name} · ${row.report!.subject_name}`,
                      })
                    }
                  >
                    {t('admin.safety.openWhole')}
                  </Button>
                </div>
              ) : null}
            </section>
          ) : null}
          {row.replies.map((r) => (
            <section key={r.at} className="flex flex-col gap-1">
              <h3 className="font-medium">{t('admin.safety.replyGiven', { date: date(r.at) })}</h3>
              <p className="whitespace-pre-wrap break-words">{r.text}</p>
            </section>
          ))}
          {open ? (
            <label className="grid gap-2">
              <span className="font-medium">{t('admin.safety.replyLabel')}</span>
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
          ) : null}
        </div>
      ) : null}
    </SidePanel>
  );
}
