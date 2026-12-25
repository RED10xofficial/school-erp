import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { replyToEventMobile, type Answer, type CalendarEvent } from '../../api/calendar';
import { ApiError, callAuthed } from '../../api/http';
import { formatDateLabel } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { spacing } from '../../theme/tokens';
import { ChoiceRow } from '../../ui/form/ChoiceRow';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { CalendarEventCard } from './CalendarEventCard';
import { currentAnswer } from './event-news';
import { reloadCalendar, useChildCalendar } from './useChildCalendar';

type Props = { eventId: string; onBack: () => void; onSent: () => void };

/** F43 — answer the school's question about an event, or change the answer. */
export function EventReplyScreen({ eventId, onBack, onSent }: Props) {
  const { t } = useTranslation();
  const child = useSelectedChild();
  const { data, loading, error, refresh } = useChildCalendar(child.student_id);
  const [changed, setChanged] = useState(false);
  const event = data?.find((e) => e.id === eventId);
  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('parent.events.replyTitle')} subtitle={child.display_name} onBack={onBack} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.calendar.error.load')}
        onRetry={refresh}
        empty={!event?.question}
        emptyTitle={t('parent.events.gone')}
      >
        {/* Keyed: after the school changes the dates or the question the choice starts empty again. */}
        {event?.question ? (
          <ReplyForm
            key={event.start_date + event.end_date + event.question.kind}
            event={event}
            changed={changed}
            onChanged={() => setChanged(true)}
            onSent={onSent}
          />
        ) : null}
      </AsyncState>
    </Screen>
  );
}

type FormProps = {
  event: CalendarEvent;
  /** The last try was refused because the school had changed the event. */
  changed: boolean;
  onChanged: () => void;
  onSent: () => void;
};

function ReplyForm({ event, changed, onChanged, onSent }: FormProps) {
  const { t, i18n } = useTranslation();
  const child = useSelectedChild();
  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';
  const question = event.question!;
  const reply = currentAnswer(event);
  const [answer, setAnswer] = useState<Answer | null>(reply?.answer ?? null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!answer) return;
    setSending(true);
    setError(null);
    try {
      await callAuthed((token) => replyToEventMobile(token, event, answer));
      await reloadCalendar(child.student_id);
      onSent();
    } catch (e) {
      // CLOSED and CHANGED: the reload shows the closed question or the changed event.
      const code = e instanceof ApiError ? e.code : '';
      if (code === 'CHANGED') onChanged();
      else setError(t(code === 'CLOSED' ? 'parent.events.closed' : 'parent.events.error.send'));
      await reloadCalendar(child.student_id);
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <CalendarEventCard event={event} locale={locale} />
      {question.open && (changed || question.reply?.outdated) ? (
        <Notice tone="warning" message={t(changed ? 'parent.events.changed' : 'parent.events.askedAgain')} />
      ) : null}
      {reply && !reply.mine ? (
        <Notice
          tone="info"
          message={t('parent.events.otherGuardian', { answer: t(`calendar.answer.${reply.answer}`) })}
        />
      ) : null}
      {question.open ? (
        <>
          <Section
            title={t(`calendar.question.kind.${question.kind}`)}
            footnote={t('parent.events.until', { date: formatDateLabel(question.answer_by, locale) })}
          >
            {(['yes', 'no'] as const).map((value) => (
              <ChoiceRow
                key={value}
                label={t(`parent.events.choice.${question.kind}.${value}`, { name: child.display_name })}
                selected={value === answer}
                onPress={() => (setAnswer(value), setError(null))}
              />
            ))}
          </Section>
          {error ? <Notice message={error} /> : null}
          <GlassButton onPress={() => void send()} loading={sending} disabled={!answer}>
            {t('parent.events.send')}
          </GlassButton>
        </>
      ) : (
        <Notice tone="info" message={t(event.cancelled ? 'calendar.cancelled' : 'parent.events.closed')} />
      )}
    </View>
  );
}
