import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { Modal } from '../components/Modal';
import { SidePanelFooter } from '../components/SidePanel';
import { announcementsApi, type AdminAnnouncementSummary } from '../lib/announcements-api';
import { schoolToday } from '../lib/announcements-display';

/** F38 — keep a sent announcement above the others until a day. */
export function PinAnnouncementDialog({
  row,
  onClose,
  onSaved,
}: {
  row: AdminAnnouncementSummary;
  onClose: () => void;
  onSaved: (messageKey: string) => void;
}) {
  const { t } = useTranslation();
  const [until, setUntil] = useState(row.pinned_until ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(pinnedUntil: string | null) {
    if (pinnedUntil !== null && (!pinnedUntil || pinnedUntil < schoolToday())) {
      return setError(t('admin.announce.error.pinnedUntil'));
    }
    setSaving(true);
    const res = await announcementsApi.pin(row.id, pinnedUntil).catch(() => null);
    setSaving(false);
    if (res?.ok) return onSaved(pinnedUntil ? 'admin.announce.pin.saved' : 'admin.announce.pin.removed');
    setError(t('admin.announce.pin.error'));
  }

  return (
    <Modal title={t('admin.announce.pin.title')} onClose={onClose}>
      <div className="flex flex-col gap-5">
        <p className="text-sm text-muted-foreground">{t('admin.announce.pin.hint', { title: row.title })}</p>
        <DatePickerField
          label={t('admin.announce.options.pinUntil')}
          value={until}
          onChange={(next) => (setUntil(next), setError(null))}
          error={error}
        />
        <SidePanelFooter>
          {row.pinned_until ? (
            <Button variant="ghost" disabled={saving} onClick={() => void save(null)}>
              {t('admin.announce.pin.remove')}
            </Button>
          ) : null}
          <Button disabled={saving} onClick={() => void save(until)}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      </div>
    </Modal>
  );
}
