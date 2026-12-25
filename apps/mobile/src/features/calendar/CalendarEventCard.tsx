import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassCard } from '../../ui/glass/GlassCard';
import type { CalendarEvent } from '../../api/calendar';

import { eventColor, formatEventDateRange } from './calendar-display';
import { formatDateLabel } from '../../lib/dates';
import { radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { createThemedStyles } from '../../theme/createThemedStyles';

type CalendarEventCardProps = {
  event: CalendarEvent;
  locale: string;
  /** Under the details: the family's answer, or the teacher's way to the answers (F43). */
  children?: ReactNode;
};

function badgeKey(event: CalendarEvent): string {
  if (event.kind === 'holiday' && event.holiday_type) {
    return `calendar.feed.holiday.${event.holiday_type}`;
  }
  return 'calendar.feed.kind.event';
}

function scopeKey(scope: CalendarEvent['scope']): string {
  return `calendar.feed.scope.${scope}`;
}

function recurrenceKey(recurrence: CalendarEvent['recurrence']): string | null {
  if (!recurrence || recurrence === 'none') return null;
  return `calendar.feed.recurrence.${recurrence}`;
}

export function CalendarEventCard({ event, locale, children }: CalendarEventCardProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const accent = eventColor(event.kind ?? 'event', event.holiday_type ?? null);
  const recurrence = recurrenceKey(event.recurrence ?? 'none');

  return (
    <GlassCard style={styles.card}>
      <View style={styles.topRow}>
        <View style={[styles.badge, { backgroundColor: `${accent}33` }]}>
          <View style={[styles.dot, { backgroundColor: accent }]} />
          <Text style={styles.badgeText}>{t(badgeKey(event))}</Text>
        </View>
        <Text style={styles.scope}>{t(scopeKey(event.scope))}</Text>
      </View>
      <Text style={[styles.title, event.cancelled && styles.struck]}>{event.title}</Text>
      <Text style={styles.meta}>
        {formatEventDateRange(event.start_date, event.end_date, locale, formatDateLabel)}
      </Text>
      {event.cancelled ? (
        <Text style={styles.warning}>
          {t('calendar.cancelled')}
          {event.cancelled.note ? `. ${event.cancelled.note}` : ''}
        </Text>
      ) : event.moved_from ? (
        <Text style={styles.warning}>
          {t('calendar.movedFrom', { date: formatDateLabel(event.moved_from.start_date, locale) })}
        </Text>
      ) : null}
      {recurrence ? (
        <Text style={styles.recurrence}>
          {t(recurrence)}
          {event.recurrence_until
            ? ` · ${t('calendar.feed.recurrenceUntil', { date: formatDateLabel(event.recurrence_until, locale) })}`
            : ''}
        </Text>
      ) : null}
      {event.body ? <Text style={styles.body}>{event.body}</Text> : null}
      {children}
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { padding: spacing.lg, gap: spacing.sm },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  dot: { width: 8, height: 8, borderRadius: radius.full },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption,
    color: colors.text,
  },
  scope: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption,
    color: colors.textMuted,
    flexShrink: 1,
    textAlign: 'right',
  },
  title: { fontFamily: fonts.semibold, fontSize: typeScale.input, color: colors.text },
  struck: { textDecorationLine: 'line-through' },
  warning: { fontFamily: fonts.semibold, fontSize: typeScale.link, color: colors.error },
  meta: { fontFamily: fonts.regular, fontSize: typeScale.caption, color: colors.textMuted },
  recurrence: { fontFamily: fonts.regular, fontSize: typeScale.caption, color: colors.textMuted },
  body: { fontFamily: fonts.regular, fontSize: typeScale.input, color: colors.text },
}));
