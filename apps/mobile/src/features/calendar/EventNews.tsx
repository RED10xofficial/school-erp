import { useTranslation } from 'react-i18next';

import type { CalendarEvent } from '../../api/calendar';
import { formatDateLabel, schoolDay } from '../../lib/dates';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';
import { formatEventDateRange } from './calendar-display';
import { eventNews, needsAnswer } from './event-news';
import { useChildCalendar } from './useChildCalendar';

type Props = { studentId: string; onAnswer: (event: CalendarEvent) => void };

/** F43 — events that wait for the family's answer, and coming ones that were moved or cancelled. */
export function EventNews({ studentId, onAnswer }: Props) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';
  const { data } = useChildCalendar(studentId);
  const rows = eventNews(data ?? [], schoolDay(new Date().toISOString()));
  if (rows.length === 0) return null;
  return (
    <Section title={t('parent.events.title')}>
      <ListGroup inset={false}>
        {rows.map((event) => {
          const asks = needsAnswer(event);
          const dates = formatEventDateRange(event.start_date, event.end_date, locale, formatDateLabel);
          return (
            <ListRow
              key={event.id}
              title={event.title}
              subtitle={asks ? `${t(`calendar.question.kind.${event.question!.kind}`)}\n${dates}` : dates}
              meta={
                asks
                  ? t('calendar.question.answerBy', { date: formatDateLabel(event.question!.answer_by, locale) })
                  : event.cancelled?.note || undefined
              }
              trailing={
                event.cancelled ? (
                  <StatusPill tone="danger" label={t('calendar.cancelled')} />
                ) : event.moved_from ? (
                  <StatusPill tone="warning" label={t('calendar.moved')} />
                ) : null
              }
              onPress={asks ? () => onAnswer(event) : undefined}
            />
          );
        })}
      </ListGroup>
    </Section>
  );
}
