import { Clock3 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AttachmentsField } from '../components/AttachmentsField';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FileList } from '../components/FileList';
import { FieldLabel } from '../components/FieldLabel';
import { Input } from '../components/Input';
import { PageSurface } from '../components/PageLayout';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { announcementsApi, type AdminAnnouncementSummary } from '../lib/announcements-api';
import { formatAnnouncementWhen, schoolDateTime } from '../lib/announcements-display';
import { AnnounceOptionsFields, readOptions, type OptionsDraft } from './AnnounceOptionsFields';

type ScheduledAnnouncementsProps = {
  items: AdminAnnouncementSummary[];
  audienceOf: (row: AdminAnnouncementSummary) => string;
  onEdit: (row: AdminAnnouncementSummary) => void;
  onChanged: (messageKey: string | null) => void;
};

/** F38 — announcements that wait to be sent, the soonest first. */
export function ScheduledAnnouncements({ items, audienceOf, onEdit, onChanged }: ScheduledAnnouncementsProps) {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (items.length === 0) return null;

  async function cancel(row: AdminAnnouncementSummary) {
    if (!window.confirm(t('admin.announce.scheduled.confirmCancel', { title: row.title }))) return;
    setBusy(row.id);
    setError(null);
    const res = await announcementsApi.cancelScheduled(row.id).catch(() => null);
    setBusy(null);
    if (res?.ok) return onChanged('admin.announce.scheduled.cancelled');
    setError(res?.body.error?.code === 'ALREADY_SENT' ? 'admin.announce.scheduled.alreadySent' : 'admin.announce.scheduled.error');
    if (res) onChanged(null);
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="scheduled-title">
      <h2 id="scheduled-title" className="text-lg font-semibold text-text">
        {t('admin.announce.scheduled.title')}
      </h2>
      {error ? <ErrorState message={t(error)} /> : null}
      <PageSurface className="divide-y divide-border p-0">
        {items.map((row) => (
          <div key={row.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-medium text-text">{row.title}</p>
              <p className="line-clamp-2 text-sm text-muted-foreground">{row.body}</p>
              <FileList files={row.files} />
              <p className="flex flex-wrap items-center gap-2 text-sm text-text">
                <Clock3 className="size-4 text-muted-foreground" aria-hidden />
                {formatAnnouncementWhen(row.published_at, i18n.language)}
                <span className="text-muted-foreground">{audienceOf(row)}</span>
                {row.needs_ack ? <Badge tone="muted">{t('admin.announce.badge.needsAck')}</Badge> : null}
                {row.pinned_until ? <Badge tone="muted">{t('admin.announce.badge.pinned')}</Badge> : null}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="secondary" disabled={busy === row.id} onClick={() => onEdit(row)}>
                {t('admin.announce.scheduled.change')}
              </Button>
              <Button variant="ghost" disabled={busy === row.id} onClick={() => void cancel(row)}>
                {t('admin.announce.scheduled.cancel')}
              </Button>
            </div>
          </div>
        ))}
      </PageSurface>
    </section>
  );
}

/** Text, time and options can change; who it goes to cannot. */
export function ScheduledEditPanel({
  row,
  audience,
  onClose,
  onSaved,
}: {
  row: AdminAnnouncementSummary;
  audience: string;
  onClose: () => void;
  onSaved: (messageKey: string) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(row.title);
  const [body, setBody] = useState(row.body);
  const [files, setFiles] = useState(row.files);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<OptionsDraft>(() => {
    const [date, time] = schoolDateTime(new Date(row.published_at)).split('T');
    return { later: true, date: date!, time: time!, needsAck: row.needs_ack, pin: !!row.pinned_until, pinUntil: row.pinned_until ?? '' };
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return setError('admin.announce.error.titleRequired');
    if (!body.trim()) return setError('admin.announce.error.bodyRequired');
    const read = readOptions(draft);
    if (!read.ok) return setError(read.error);
    setSaving(true);
    setError(null);
    const res = await announcementsApi
      .updateScheduled(row.id, { title: title.trim(), body: body.trim(), file_ids: files.map((file) => file.id), ...read.options })
      .catch(() => null);
    setSaving(false);
    if (res?.ok) return onSaved(draft.later ? 'admin.announce.scheduled.saved' : 'admin.announce.scheduled.sentNow');
    setError(res?.body.error?.code === 'ALREADY_SENT' ? 'admin.announce.scheduled.alreadySent' : 'admin.announce.scheduled.error');
  }

  return (
    <SidePanel
      title={t('admin.announce.scheduled.changeTitle')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={t(error)} /> : null}
          <SidePanelFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('roster.cancel')}
            </Button>
            <Button type="submit" form="scheduled-form" disabled={saving || adding}>
              {t(draft.later ? 'roster.save' : 'admin.announce.publish')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <form id="scheduled-form" noValidate className="flex flex-col gap-4" onSubmit={(e) => void handleSubmit(e)}>
        <p className="text-sm text-muted-foreground">{t('admin.announce.scheduled.audience', { audience })}</p>
        <Input label={t('admin.announce.field.title')} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} required />
        <div className="flex flex-col gap-2">
          <FieldLabel htmlFor="scheduled-body" label={t('admin.announce.field.body')} required />
          <textarea
            id="scheduled-body"
            className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={body}
            maxLength={8000}
            onChange={(e) => setBody(e.target.value)}
            required
          />
        </div>
        <AttachmentsField value={files} onChange={setFiles} busy={adding} onBusy={setAdding} />
        <AnnounceOptionsFields value={draft} onChange={(next) => (setDraft(next), setError(null))} fixedGroup={row.audience === 'custom_group'} />
        {draft.later ? null : <p className="text-sm text-muted-foreground">{t('admin.announce.scheduled.sendsNow')}</p>}
      </form>
    </SidePanel>
  );
}
