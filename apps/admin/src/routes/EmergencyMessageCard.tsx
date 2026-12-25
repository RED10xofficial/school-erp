import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { PageSurface } from '../components/PageLayout';
import { formatAnnouncementWhen } from '../lib/announcements-display';
import { emergencyApi, type Emergency, type EmergencyState, type EmergencyText } from '../lib/emergency-api';
import { EmergencyTextFields } from './EmergencyTextFields';

type EmergencyMessageCardProps = {
  message: Emergency;
  audienceLabel: string;
  onChanged: (message: Emergency) => void;
  /** Someone else changed it, so the list has to be read again. */
  onStale: () => void;
  onReport: () => void;
};

/** One urgent message. While it is open it also sends the parts that are left. */
export function EmergencyMessageCard({ message, audienceLabel, onChanged, onStale, onReport }: EmergencyMessageCardProps) {
  const { t, i18n } = useTranslation();
  const [sending, setSending] = useState(message.sending);
  const [stopped, setStopped] = useState(false);
  const [round, setRound] = useState(0);
  const [editing, setEditing] = useState<{ state: EmergencyState; text: EmergencyText } | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const last = message.updates[message.updates.length - 1]!;
  const unfinished = !message.ended && message.sending !== null && !message.sending.done;

  useEffect(() => {
    if (!unfinished) return;
    let left = false;
    setStopped(false);
    void (async () => {
      while (!left) {
        const res = await emergencyApi.sendNext(message.id);
        if (left) return;
        if (!res.ok) {
          setStopped(true);
          return;
        }
        setSending(res.body);
        if (res.body.done) return;
      }
    })();
    return () => {
      left = true;
    };
  }, [message.id, unfinished, round]);

  async function save() {
    if (!editing) return;
    setSaving(true);
    setFailed(false);
    const res = await emergencyApi.update(message.id, { version: message.version, ...editing });
    setSaving(false);
    if (res.ok) {
      setEditing(null);
      onChanged(res.body);
    } else if (res.status === 409) {
      setEditing(null);
      onStale();
    } else {
      setFailed(true);
    }
  }

  const clearText = (): EmergencyText => ({
    en: i18n.getFixedT('en')('admin.emergency.template.clear'),
    ml: i18n.getFixedT('ml')('admin.emergency.template.clear'),
  });

  return (
    <PageSurface className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-medium text-text">{t(`admin.emergency.kind.${message.kind}`)}</h3>
        <Badge tone={message.ended ? 'muted' : message.state === 'clear' ? 'success' : 'error'}>
          {t(message.ended ? 'admin.emergency.state.ended' : `admin.emergency.state.${message.state}`)}
        </Badge>
        <span className="text-sm text-muted-foreground">
          {audienceLabel} · {formatAnnouncementWhen(last.at, i18n.language)}
        </span>
      </div>
      <Texts text={last.text} />
      {message.updates.length > 1 ? (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">
            {t('admin.emergency.earlier', { count: message.updates.length - 1 })}
          </summary>
          <ul className="mt-2 flex flex-col gap-3">
            {message.updates.slice(0, -1).map((update) => (
              <li key={update.at}>
                <p>{formatAnnouncementWhen(update.at, i18n.language)}</p>
                <Texts text={update.text} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {sending ? (
        <p role="status" className="text-sm text-muted-foreground">
          {sending.done
            ? t('admin.emergency.sent', { count: sending.phones })
            : t('admin.emergency.sending', { checked: sending.checked, total: sending.total })}
        </p>
      ) : null}
      {stopped && !sending?.done ? (
        <ErrorState message={t('admin.emergency.error.stopped')} onRetry={() => setRound((n) => n + 1)} />
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={onReport}>
          {t('admin.emergency.report.open')}
        </Button>
        {message.ended ? null : (
          <>
            <Button type="button" variant="secondary" onClick={() => setEditing({ state: 'active', text: last.text })}>
              {t('admin.emergency.update.open')}
            </Button>
            {message.state === 'active' ? (
              <Button type="button" variant="secondary" onClick={() => setEditing({ state: 'clear', text: clearText() })}>
                {t('admin.emergency.clear.open')}
              </Button>
            ) : null}
          </>
        )}
      </div>

      {editing ? (
        <Modal
          title={t(editing.state === 'clear' ? 'admin.emergency.clear.title' : 'admin.emergency.update.title')}
          onClose={() => (saving ? undefined : setEditing(null))}
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{t('admin.emergency.update.hint')}</p>
            <EmergencyTextFields text={editing.text} onChange={(text) => setEditing({ ...editing, text })} />
            {failed ? <ErrorState message={t('admin.emergency.error.send')} /> : null}
            <div className="flex justify-end">
              <Button
                type="button"
                disabled={saving || (!editing.text.en.trim() && !editing.text.ml.trim())}
                onClick={() => void save()}
              >
                {t('admin.emergency.update.send')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </PageSurface>
  );
}

function Texts({ text }: { text: EmergencyText }) {
  return (['en', 'ml'] as const)
    .filter((language) => text[language])
    .map((language) => (
      <p key={language} lang={language} className="whitespace-pre-wrap text-sm text-text">
        {text[language]}
      </p>
    ));
}
