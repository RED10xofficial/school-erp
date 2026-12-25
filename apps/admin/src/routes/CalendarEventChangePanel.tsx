import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { calendarApi, eventError, type CalendarEvent } from '../lib/calendar-api';
import type { ClassWithDivisions } from '../lib/roster-api';
import { CalendarQuestionFields } from './CalendarQuestionFields';

type Props = {
  event: CalendarEvent;
  classes: ClassWithDivisions[];
  onClose: () => void;
  onBack: () => void;
  onSaved: (event: CalendarEvent) => void;
};

/** F43 — new dates for an event, a question about it, or more time to answer. */
export function CalendarEventChangePanel({ event, classes, onClose, onBack, onSaved }: Props) {
  const { t } = useTranslation();
  const [start, setStart] = useState(event.start_date);
  const [end, setEnd] = useState(event.end_date);
  const [question, setQuestion] = useState(event.question);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const moved = start !== event.start_date || end !== event.end_date;

  async function save() {
    setBusy(true);
    setError(null);
    const res = await calendarApi.change(event.id, { start_date: start, end_date: end, question }).catch(() => null);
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
            <Button type="submit" form="calendar-change-form" disabled={busy}>
              {t('admin.calendar.change.save')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <form
        id="calendar-change-form"
        className="grid gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t('admin.calendar.field.startDate')}
            type="date"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (end < e.target.value) setEnd(e.target.value);
            }}
          />
          <Input
            label={t('admin.calendar.field.endDate')}
            type="date"
            value={end}
            min={start}
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>
        {event.kind === 'holiday' ? null : (
          <CalendarQuestionFields
            value={question}
            startDate={start}
            wholeSchool={event.scope === 'school'}
            classes={classes}
            required={event.question !== null}
            onChange={setQuestion}
          />
        )}
        {moved ? (
          <p className="rounded-md bg-warning-muted p-3 text-sm text-warning">
            {t(event.question ? 'admin.calendar.change.movedAsked' : 'admin.calendar.change.moved')}
          </p>
        ) : null}
      </form>
    </SidePanel>
  );
}
