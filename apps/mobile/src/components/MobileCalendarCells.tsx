import { StyleSheet, Text, View } from 'react-native';

import { GlassPressable } from './GlassPressable';
import type { CalendarInstance } from '../lib/calendar-display';
import { eventColor, isToday, weekDayHeader } from '../lib/calendar-display';
import { formatDateLabel, isoToLocalDate } from '../lib/dates';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

const MAX_DOTS = 3;

export function MonthDayCell({
  iso,
  locale,
  dayEvents,
  inMonth,
  selected,
  onPress,
}: {
  iso: string;
  locale: string;
  dayEvents: CalendarInstance[];
  inMonth: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const today = isToday(iso);
  const dayNum = isoToLocalDate(iso).getDate();

  return (
    <GlassPressable
      haptic="selection"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${formatDateLabel(iso, locale)}, ${dayEvents.length} events`}
      style={cellStyles.dayCell}
    >
      <View
        style={[
          cellStyles.dayInner,
          !inMonth && cellStyles.dayMuted,
          selected && cellStyles.daySelected,
          today && !selected && cellStyles.dayToday,
        ]}
      >
        <Text
          style={[
            cellStyles.dayNum,
            !inMonth && cellStyles.dayNumMuted,
            selected && cellStyles.dayNumSelected,
          ]}
        >
          {dayNum}
        </Text>
        <View style={cellStyles.dots}>
          {dayEvents.slice(0, MAX_DOTS).map((row) => (
            <View
              key={row.instance_id}
              style={[cellStyles.dot, { backgroundColor: eventColor(row.kind, row.holiday_type) }]}
            />
          ))}
        </View>
        {selected && dayEvents[0] ? (
          <Text numberOfLines={2} style={cellStyles.eventTitle}>
            {dayEvents[0].title}
          </Text>
        ) : null}
      </View>
    </GlassPressable>
  );
}

export function WeekDayCell({
  iso,
  locale,
  selected,
  hasEvents,
  onPress,
}: {
  iso: string;
  locale: string;
  selected: boolean;
  hasEvents: boolean;
  onPress: () => void;
}) {
  const { dow, day } = weekDayHeader(iso, locale);
  const today = isToday(iso);

  return (
    <GlassPressable
      haptic="selection"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={formatDateLabel(iso, locale)}
      style={cellStyles.weekDayCell}
    >
      <Text style={cellStyles.weekDow}>{dow}</Text>
      <View
        style={[
          cellStyles.weekDayBubble,
          selected && cellStyles.daySelected,
          today && !selected && cellStyles.dayToday,
        ]}
      >
        <Text style={[cellStyles.weekDayNum, selected && cellStyles.dayNumSelected]}>{day}</Text>
      </View>
      <View style={[cellStyles.weekDot, hasEvents && cellStyles.weekDotActive]} />
    </GlassPressable>
  );
}

export const cellStyles = StyleSheet.create({
  dayCell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 2 },
  dayInner: {
    flex: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: spacing.sm,
  },
  dayMuted: { opacity: 0.45 },
  daySelected: { backgroundColor: colors.primaryBrand },
  dayToday: { borderWidth: 1, borderColor: colors.primaryBrand },
  dayNum: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.link,
    color: colors.text,
  },
  dayNumMuted: { color: colors.textMuted },
  dayNumSelected: { color: '#FFFFFF' },
  dots: { flexDirection: 'row', gap: 3, minHeight: 6, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: radius.full },
  eventTitle: {
    fontFamily: fonts.regular,
    fontSize: 9,
    lineHeight: 11,
    color: '#FFFFFF',
    textAlign: 'center',
    paddingHorizontal: 2,
  },
  weekDayCell: { flex: 1, alignItems: 'center', gap: spacing.sm },
  weekDow: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption,
    color: colors.textMuted,
  },
  weekDayBubble: {
    width: touch.min - 8,
    height: touch.min - 8,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDayNum: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.input,
    color: colors.text,
  },
  weekDot: {
    width: 5,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: 'transparent',
  },
  weekDotActive: { backgroundColor: colors.primaryBrand },
});
