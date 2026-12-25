import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import type { AttendanceStatus, DayHalf } from '../../api/attendance';

import { isoToLocalDate, localDateToIso } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import type { ThemeColors } from '../../theme/theme-palettes';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type DayItem = { date: string; status: AttendanceStatus; late_at: string | null; half_leave: DayHalf | null };

type AttendanceMonthCalendarProps = {
  month: string;
  items: DayItem[];
  todayIso: string;
  onMonthChange: (month: string) => void;
  onFutureDayPress: (date: string) => void;
};

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

function shiftMonth(isoMonth: string, delta: number): string {
  const [y, m] = isoMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function daysInMonth(isoMonth: string): number {
  const [y, m] = isoMonth.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function borderColor(status: AttendanceStatus, colors: ThemeColors): string {
  if (status === 'present') return colors.success;
  if (status === 'absent') return colors.error;
  if (status === 'leave') return colors.warning;
  return colors.textMuted;
}

function statusByDate(items: DayItem[]): Map<string, AttendanceStatus> {
  return new Map(items.map((i) => [i.date, i.status]));
}

export function AttendanceMonthCalendar({
  month,
  items,
  todayIso,
  onMonthChange,
  onFutureDayPress,
}: AttendanceMonthCalendarProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, i18n } = useTranslation();
  const statusMap = statusByDate(items);
  const halfByDate = new Map(items.map((i) => [i.date, i.half_leave]));
  const lateByDate = new Map(items.map((i) => [i.date, i.late_at]));
  const [year, mon] = month.split('-').map(Number);
  const monthLabel = isoToLocalDate(`${month}-01`).toLocaleDateString(i18n.language, {
    month: 'long',
    year: 'numeric',
  });
  const totalDays = daysInMonth(month);
  const leadingBlanks = isoToLocalDate(`${month}-01`).getDay();
  const cells: Array<number | null> = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: totalDays }, (_, i) => i + 1),
  ];

  return (
    <GlassCard style={styles.panel}>
      <View style={styles.header}>
        <GlassPressable
          haptic="light"
          onPress={() => onMonthChange(shiftMonth(month, -1))}
          accessibilityRole="button"
          accessibilityLabel={t('parent.attendance.calendar.prevMonth')}
          style={styles.navBtn}
        >
          <Text style={styles.navLabel}>‹</Text>
        </GlassPressable>
        <Text style={styles.monthLabel}>{monthLabel}</Text>
        <GlassPressable
          haptic="light"
          onPress={() => onMonthChange(shiftMonth(month, 1))}
          accessibilityRole="button"
          accessibilityLabel={t('parent.attendance.calendar.nextMonth')}
          style={styles.navBtn}
        >
          <Text style={styles.navLabel}>›</Text>
        </GlassPressable>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((d) => (
          <Text key={d} style={styles.weekday}>
            {new Date(2026, 0, 4 + d).toLocaleDateString(i18n.language, { weekday: 'short' })}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((day, idx) => {
          if (day == null) {
            return <View key={`blank-${idx}`} style={styles.cell} />;
          }
          const date = localDateToIso(new Date(year, mon - 1, day));
          const isFuture = date > todayIso;
          const status = statusMap.get(date) ?? 'unmarked';
          const half = halfByDate.get(date);
          const label = `${lateByDate.get(date) ? t('attendance.lateAt', { time: lateByDate.get(date) }) : t(`teacher.attendance.status.${status}`)}${half ? `, ${t(`attendance.halfLeave.${half}`)}` : ''}`;
          const isToday = date === todayIso;
          const border = isFuture ? colors.border : borderColor(status, colors);

          const cell = (
            <View
              style={[
                styles.dayInner,
                { borderColor: border },
                isToday ? styles.todayRing : null,
                isFuture ? styles.futureDay : null,
              ]}
            >
              <Text style={[styles.dayNum, isToday ? styles.dayNumToday : null]}>{day}</Text>
              {half ? <View style={styles.halfDot} /> : null}
            </View>
          );

          if (isFuture) {
            return (
              <GlassPressable
                key={date}
                haptic="light"
                onPress={() => onFutureDayPress(date)}
                accessibilityRole="button"
                accessibilityLabel={t('parent.attendance.calendar.applyLeave', { date })}
                style={styles.cell}
              >
                {cell}
              </GlassPressable>
            );
          }

          return (
            <View
              key={date}
              style={styles.cell}
              accessible
              accessibilityLabel={`${date}, ${label}`}
            >
              {cell}
            </View>
          );
        })}
      </View>
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  panel: { padding: spacing.md, gap: spacing.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    minWidth: touch.min,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navLabel: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  monthLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    padding: 2,
  },
  dayInner: {
    flex: 1,
    borderWidth: 2,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  halfDot: { position: 'absolute', bottom: 4, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warning },
  futureDay: {
    borderStyle: 'dashed',
    opacity: 0.85,
  },
  todayRing: {
    backgroundColor: colors.primaryMuted,
  },
  dayNum: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  dayNumToday: {
    fontFamily: fonts.semibold,
  },
}));
