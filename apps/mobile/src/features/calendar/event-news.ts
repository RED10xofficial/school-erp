import type { CalendarEvent } from '../../api/calendar';

/** The answer that counts now. One given before the event was moved does not. */
export const currentAnswer = (event: CalendarEvent) => {
  const reply = event.question?.reply;
  return reply && !reply.outdated ? reply : null;
};

export const needsAnswer = (event: CalendarEvent) => !!event.question?.open && !currentAnswer(event);

/** Coming events the family must answer, soonest last day first, then those moved or cancelled. */
export function eventNews(events: CalendarEvent[], today: string): CalendarEvent[] {
  const coming = events.filter((e) => e.end_date >= today);
  const toAnswer = coming
    .filter(needsAnswer)
    .sort((a, b) => a.question!.answer_by.localeCompare(b.question!.answer_by));
  const changed = coming
    .filter((e) => !needsAnswer(e) && (e.cancelled || e.moved_from))
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  return [...toAnswer, ...changed];
}
