import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from './GlassPanel';
import type { CalendarEvent } from '../lib/api';
import { eventColor, formatEventDateRange } from '../lib/calendar-display';
import { formatDateLabel } from '../lib/dates';
import { colors, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type CalendarEventCardProps = {
  event: CalendarEvent;
  locale: string;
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

export function CalendarEventCard({ event, locale }: CalendarEventCardProps) {
  const { t } = useTranslation();
  const accent = eventColor(event.kind ?? 'event', event.holiday_type ?? null);
  const recurrence = recurrenceKey(event.recurrence ?? 'none');

  return (
    <GlassPanel style={styles.card}>
      <View style={styles.topRow}>
        <View style={[styles.badge, { backgroundColor: `${accent}33` }]}>
          <View style={[styles.dot, { backgroundColor: accent }]} />
          <Text style={styles.badgeText}>{t(badgeKey(event))}</Text>
        </View>
        <Text style={styles.scope}>{t(scopeKey(event.scope))}</Text>
      </View>
      <Text style={styles.title}>{event.title}</Text>
      <Text style={styles.meta}>
        {formatEventDateRange(event.start_date, event.end_date, locale, formatDateLabel)}
      </Text>
      {recurrence ? (
        <Text style={styles.recurrence}>
          {t(recurrence)}
          {event.recurrence_until
            ? ` · ${t('calendar.feed.recurrenceUntil', { date: formatDateLabel(event.recurrence_until, locale) })}`
            : ''}
        </Text>
      ) : null}
      {event.body ? <Text style={styles.body}>{event.body}</Text> : null}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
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
  meta: { fontFamily: fonts.regular, fontSize: typeScale.caption, color: colors.textMuted },
  recurrence: { fontFamily: fonts.regular, fontSize: typeScale.caption, color: colors.textMuted },
  body: { fontFamily: fonts.regular, fontSize: typeScale.input, color: colors.text },
});
