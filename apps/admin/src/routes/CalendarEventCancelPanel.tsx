import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { calendarApi, eventError, type CalendarEvent } from '../lib/calendar-api';

type Props = {
  event: CalendarEvent;
  onClose: () => void;
  onBack: () => void;
  onSaved: (event: CalendarEvent) => void;
};

/** F43 — the event stays on the calendar, marked as cancelled. */
export function CalendarEventCancelPanel({ event, onClose, onBack, onSaved }: Props) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const res = await calendarApi.cancel(event.id, note.trim()).catch(() => null);
    setBusy(false);
    if (res?.ok) onSaved(res.body.event);
    else setError(t(eventError(res?.body.error?.code, 'save')));
  }

  return (
    <SidePanel
      title={event.title}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={error} /> : null}
          <SidePanelFooter>
            <Button variant="ghost" onClick={onBack}>
              {t('admin.certificates.back')}
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void save()}>
              {t('admin.calendar.cancel.open')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="rounded-md bg-warning-muted p-3 text-sm text-warning">
          {t(event.recurrence === 'none' ? 'admin.calendar.cancel.ask' : 'admin.calendar.cancel.askAll')}
        </p>
        <Input
          label={t('admin.calendar.cancel.note')}
          hint={t('admin.calendar.cancel.noteHint')}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    </SidePanel>
  );
}
