import { Text, View } from 'react-native';

import { formatDateLabel, isoToLocalDate } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { eventColor, isToday, weekDayHeader, type CalendarInstance } from './calendar-display';

const MAX_DOTS = 3;

type MonthDayCellProps = {
  iso: string;
  locale: string;
  dayEvents: CalendarInstance[];
  inMonth: boolean;
  selected: boolean;
  onPress: () => void;
};

export function MonthDayCell({ iso, locale, dayEvents, inMonth, selected, onPress }: MonthDayCellProps) {
  const styles = useStyles();
  const today = isToday(iso);

  return (
    <GlassPressable
      haptic="selection"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${formatDateLabel(iso, locale)}, ${dayEvents.length}`}
      style={styles.dayCell}
    >
      <View style={[styles.bubble, selected && styles.selected, today && !selected && styles.today]}>
        <Text style={[styles.dayNum, !inMonth && styles.muted, selected && styles.onSelected]}>
          {isoToLocalDate(iso).getDate()}
        </Text>
      </View>
      <View style={styles.dots}>
        {dayEvents.slice(0, MAX_DOTS).map((row) => (
          <View key={row.instance_id} style={[styles.dot, { backgroundColor: eventColor(row.kind, row.holiday_type) }]} />
        ))}
      </View>
    </GlassPressable>
  );
}

type WeekDayCellProps = {
  iso: string;
  locale: string;
  selected: boolean;
  hasEvents: boolean;
  onPress: () => void;
};

export function WeekDayCell({ iso, locale, selected, hasEvents, onPress }: WeekDayCellProps) {
  const styles = useStyles();
  const { dow, day } = weekDayHeader(iso, locale);
  const today = isToday(iso);

  return (
    <GlassPressable
      haptic="selection"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={formatDateLabel(iso, locale)}
      style={styles.weekCell}
    >
      <Text style={styles.weekDow}>{dow}</Text>
      <View style={[styles.bubble, selected && styles.selected, today && !selected && styles.today]}>
        <Text style={[styles.dayNum, selected && styles.onSelected]}>{day}</Text>
      </View>
      <View style={[styles.dot, hasEvents ? styles.dotActive : null]} />
    </GlassPressable>
  );
}

const BUBBLE = touch.min - 6;

const useStyles = createThemedStyles(({ colors }) => ({
  dayCell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4, gap: 3 },
  weekCell: { flex: 1, alignItems: 'center', gap: 6 },
  bubble: {
    width: BUBBLE,
    height: BUBBLE,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.primaryBrand },
  today: { borderWidth: 1.5, borderColor: colors.primaryAccent },
  dayNum: { fontFamily: fonts.semibold, fontSize: typeScale.body, color: colors.text, fontVariant: ['tabular-nums'] },
  muted: { color: colors.textTertiary },
  onSelected: { color: colors.primaryForeground },
  dots: { flexDirection: 'row', gap: 3, height: 5 },
  dot: { width: 5, height: 5, borderRadius: radius.full },
  dotActive: { backgroundColor: colors.primaryAccent },
  weekDow: { fontFamily: fonts.semibold, fontSize: typeScale.caption, color: colors.textMuted },
}));
