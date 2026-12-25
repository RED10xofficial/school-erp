import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import type { CalendarEvent } from '../lib/calendar-api';
import { dayLabel } from '../lib/calendar-display';
import type { ClassWithDivisions } from '../lib/roster-api';

type Props = {
  event: CalendarEvent;
  classes: ClassWithDivisions[];
  onOpen: (view: 'change' | 'cancel' | 'replies') => void;
};

/** F43 — moved, cancelled or asked, and what the office can do with the event. */
export function CalendarEventStatus({ event, classes, onOpen }: Props) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';
  const { question, moved_from: moved, cancelled } = event;
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const repeats = event.recurrence !== 'none';
  const open = !cancelled && (repeats || event.end_date >= today);
  const asked = question?.class_ids
    ? classes
        .filter((klass) => question.class_ids!.includes(klass.id))
        .map((klass) => klass.name)
        .join(', ')
    : null;

  return (
    <section className="flex flex-col gap-3">
      {cancelled ? (
        <p className="rounded-md bg-error-muted p-3 text-sm text-error">
          <strong className="font-semibold">{t('calendar.cancelled')}</strong>
          {cancelled.note ? <span className="block break-words">{cancelled.note}</span> : null}
        </p>
      ) : null}
      {moved && !cancelled ? (
        <p className="rounded-md bg-warning-muted p-3 text-sm text-warning">
          {t('calendar.movedFrom', { date: dayLabel(moved.start_date, locale) })}
        </p>
      ) : null}
      {question ? (
        <div className="flex flex-col gap-3 rounded-md border border-border p-3">
          <div>
            <p className="font-medium text-text">{t(`calendar.question.kind.${question.kind}`)}</p>
            <p className="text-sm text-muted-foreground">
              {t('calendar.question.answerBy', { date: dayLabel(question.answer_by, locale) })}
            </p>
            {asked ? (
              <p className="text-sm text-muted-foreground">{t('admin.calendar.question.asked', { classes: asked })}</p>
            ) : null}
          </div>
          <Button variant="secondary" className="self-start" onClick={() => onOpen('replies')}>
            {t('admin.calendar.replies.open')}
          </Button>
        </div>
      ) : null}
      {open ? (
        <div className="flex flex-wrap gap-2">
          {repeats ? null : (
            <Button variant="secondary" onClick={() => onOpen('change')}>
              {t(
                event.kind === 'holiday'
                  ? 'admin.calendar.change.openHoliday'
                  : question
                    ? 'admin.calendar.change.open'
                    : 'admin.calendar.change.openAsk',
              )}
            </Button>
          )}
          <Button variant="ghost" className="text-error" onClick={() => onOpen('cancel')}>
            {t('admin.calendar.cancel.open')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
