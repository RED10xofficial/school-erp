import { useMemo, useRef, useState, type ComponentRef, type ReactElement, type ReactNode } from 'react';
import { ScrollView, Text, View, type RefreshControlProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatDateLabel, isoToLocalDate, localDateToIso, todayIsoLocal } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { ChevronRightIcon } from '../../ui/icons/TabIcons';
import { Section } from '../../ui/layout/Section';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';
import { useScreenPadding } from '../../ui/layout/useScreenPadding';
import type { CalendarEvent } from '../../api/calendar';
import { CalendarEventCard } from './CalendarEventCard';
import {
  eventsForDate,
  expandCalendarEvents,
  isSameMonth,
  monthGridDays,
  periodLabel,
  rangeForView,
  shiftAnchor,
  weekdayLabels,
  weekDays,
  type CalendarInstance,
  type CalendarView,
} from './calendar-display';
import { MonthDayCell, WeekDayCell } from './MobileCalendarCells';

type MobileMonthCalendarProps = {
  events: CalendarEvent[];
  locale: string;
  dayEmptyMessage: string;
  /** Screen header rendered at the top of the scroll content. */
  header?: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Extra content in an event's card (F43). */
  renderExtra?: (event: CalendarInstance) => ReactNode;
};

/** Month / week / day calendar with the selected day's events listed underneath. */
export function MobileMonthCalendar({ events, locale, dayEmptyMessage, header, refreshControl, renderExtra }: MobileMonthCalendarProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const padding = useScreenPadding();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [view, setView] = useState<CalendarView>('month');
  const [anchor, setAnchor] = useState(() => isoToLocalDate(todayIsoLocal()));

  const selectedIso = localDateToIso(anchor);
  const range = useMemo(() => rangeForView(view, anchor), [anchor, view]);
  const instances = useMemo(() => expandCalendarEvents(events, range.start, range.end), [events, range.end, range.start]);
  const selectedEvents = useMemo(() => eventsForDate(instances, selectedIso), [instances, selectedIso]);
  const monthDays = useMemo(() => monthGridDays(anchor), [anchor]);
  const weekRow = useMemo(() => weekDays(anchor), [anchor]);
  const headers = useMemo(() => weekdayLabels(locale), [locale]);

  const views = [
    { value: 'month', label: t('admin.calendar.view.month') },
    { value: 'week', label: t('admin.calendar.view.week') },
    { value: 'day', label: t('admin.calendar.view.day') },
  ] as const;

  function selectDay(iso: string) {
    setAnchor(isoToLocalDate(iso));
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scrollView}
      refreshControl={refreshControl}
      contentContainerStyle={[styles.scroll, padding]}
      showsVerticalScrollIndicator={false}
    >
      {header}
      <GlassCard padding="md" contentStyle={styles.card}>
        <SegmentedControl options={views} value={view} onChange={setView} />
        <View style={styles.navRow}>
          <Text style={styles.period} accessibilityRole="header">
            {periodLabel(view, anchor, locale)}
          </Text>
          <GlassPressable
            haptic="selection"
            onPress={() => setAnchor(isoToLocalDate(todayIsoLocal()))}
            accessibilityRole="button"
            accessibilityLabel={t('parent.calendar.nav.today')}
            style={styles.today}
          >
            <Text style={styles.todayText}>{t('parent.calendar.nav.today')}</Text>
          </GlassPressable>
          <GlassPressable
            haptic="light"
            onPress={() => setAnchor((prev) => shiftAnchor(view, prev, -1))}
            accessibilityRole="button"
            accessibilityLabel={t('parent.calendar.nav.prev')}
            style={styles.navBtn}
          >
            <View style={styles.flip}>
              <ChevronRightIcon color={colors.primaryAccent} size={22} />
            </View>
          </GlassPressable>
          <GlassPressable
            haptic="light"
            onPress={() => setAnchor((prev) => shiftAnchor(view, prev, 1))}
            accessibilityRole="button"
            accessibilityLabel={t('parent.calendar.nav.next')}
            style={styles.navBtn}
          >
            <ChevronRightIcon color={colors.primaryAccent} size={22} />
          </GlassPressable>
        </View>

        {view === 'month' ? (
          <View>
            <View style={styles.weekHeader}>
              {headers.map((label, index) => (
                <Text key={`weekday-${index}`} style={styles.weekHeaderText}>
                  {label}
                </Text>
              ))}
            </View>
            <View style={styles.grid}>
              {monthDays.map((iso) => (
                <MonthDayCell
                  key={iso}
                  iso={iso}
                  locale={locale}
                  dayEvents={eventsForDate(instances, iso)}
                  inMonth={isSameMonth(iso, anchor)}
                  selected={iso === selectedIso}
                  onPress={() => selectDay(iso)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {view === 'week' ? (
          <View style={styles.weekStrip}>
            {weekRow.map((iso) => (
              <WeekDayCell
                key={iso}
                iso={iso}
                locale={locale}
                selected={iso === selectedIso}
                hasEvents={eventsForDate(instances, iso).length > 0}
                onPress={() => selectDay(iso)}
              />
            ))}
          </View>
        ) : null}
      </GlassCard>

      <Section title={formatDateLabel(selectedIso, locale)}>
        {selectedEvents.length === 0 ? (
          <Text style={styles.dayEmpty}>{dayEmptyMessage}</Text>
        ) : (
          selectedEvents.map((row) => (
            <CalendarEventCard
              key={row.instance_id}
              event={{ ...row, start_date: row.instance_start, end_date: row.instance_end }}
              locale={locale}
            >
              {renderExtra?.(row)}
            </CalendarEventCard>
          ))
        )}
      </Section>
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  scrollView: { flex: 1 },
  scroll: { gap: spacing.lg },
  card: { gap: spacing.md },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  period: { flex: 1, fontFamily: fonts.semibold, fontSize: typeScale.headline, color: colors.text },
  today: {
    minHeight: touch.min - 8,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: colors.primaryMuted,
  },
  todayText: { fontFamily: fonts.semibold, fontSize: typeScale.link, color: colors.primaryAccent },
  navBtn: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  flip: { transform: [{ scaleX: -1 }] },
  weekHeader: { flexDirection: 'row', marginBottom: 4 },
  weekHeaderText: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption,
    color: colors.textMuted,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekStrip: { flexDirection: 'row', gap: spacing.sm },
  dayEmpty: {
    fontFamily: fonts.regular,
    fontSize: typeScale.link,
    color: colors.textMuted,
    paddingHorizontal: 4,
  },
}));
