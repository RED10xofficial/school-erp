import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type RefreshControlProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CalendarEventCard } from './CalendarEventCard';
import { MonthDayCell, WeekDayCell } from './MobileCalendarCells';
import { GlassPanel } from './GlassPanel';
import { GlassPressable } from './GlassPressable';
import type { CalendarEvent } from '../lib/api';
import type { CalendarView } from '../lib/calendar-display';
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
} from '../lib/calendar-display';
import { formatDateLabel, isoToLocalDate, localDateToIso, todayIsoLocal } from '../lib/dates';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type MobileMonthCalendarProps = {
  events: CalendarEvent[];
  locale: string;
  dayEmptyMessage: string;
  refreshControl?: React.ReactElement<RefreshControlProps>;
};

const VIEWS: CalendarView[] = ['month', 'week', 'day'];

function SelectedDayEvents({
  selectedIso,
  selectedEvents,
  locale,
  dayEmptyMessage,
}: {
  selectedIso: string;
  selectedEvents: ReturnType<typeof eventsForDate>;
  locale: string;
  dayEmptyMessage: string;
}) {
  return (
    <View style={styles.eventsSection}>
      <Text style={styles.dayHeading}>{formatDateLabel(selectedIso, locale)}</Text>
      {selectedEvents.length === 0 ? (
        <Text style={styles.dayEmpty}>{dayEmptyMessage}</Text>
      ) : (
        selectedEvents.map((row) => (
          <CalendarEventCard
            key={row.instance_id}
            event={{ ...row, start_date: row.instance_start, end_date: row.instance_end }}
            locale={locale}
          />
        ))
      )}
    </View>
  );
}

export function MobileMonthCalendar({
  events,
  locale,
  dayEmptyMessage,
  refreshControl,
}: MobileMonthCalendarProps) {
  const { t } = useTranslation();
  const scrollRef = useRef<ScrollView>(null);
  const [view, setView] = useState<CalendarView>('month');
  const [anchor, setAnchor] = useState(() => isoToLocalDate(todayIsoLocal()));

  function selectDay(iso: string) {
    setAnchor(isoToLocalDate(iso));
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  }

  const selectedIso = localDateToIso(anchor);
  const range = useMemo(() => rangeForView(view, anchor), [anchor, view]);
  const instances = useMemo(
    () => expandCalendarEvents(events, range.start, range.end),
    [events, range.end, range.start],
  );
  const selectedEvents = useMemo(
    () => eventsForDate(instances, selectedIso),
    [instances, selectedIso],
  );
  const monthDays = useMemo(() => monthGridDays(anchor), [anchor]);
  const weekRow = useMemo(() => weekDays(anchor), [anchor]);
  const headers = useMemo(() => weekdayLabels(locale), [locale]);

  const viewLabels: Record<CalendarView, string> = {
    month: t('admin.calendar.view.month'),
    week: t('admin.calendar.view.week'),
    day: t('admin.calendar.view.day'),
  };

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scrollView}
      refreshControl={refreshControl}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      <GlassPanel style={styles.card}>
        <View style={styles.viewRow}>
          {VIEWS.map((v) => (
            <GlassPressable
              key={v}
              haptic="selection"
              onPress={() => setView(v)}
              accessibilityRole="button"
              accessibilityState={{ selected: view === v }}
              style={[styles.viewBtn, view === v && styles.viewBtnActive]}
            >
              <Text style={[styles.viewBtnText, view === v && styles.viewBtnTextActive]}>
                {viewLabels[v]}
              </Text>
            </GlassPressable>
          ))}
        </View>

        <View style={styles.navRow}>
          <GlassPressable
            haptic="light"
            onPress={() => setAnchor((prev) => shiftAnchor(view, prev, -1))}
            accessibilityRole="button"
            accessibilityLabel={t('parent.calendar.nav.prev')}
            style={styles.navBtn}
          >
            <Text style={styles.navBtnText}>‹</Text>
          </GlassPressable>
          <Text style={styles.periodLabel} accessibilityRole="header">
            {periodLabel(view, anchor, locale)}
          </Text>
          <GlassPressable
            haptic="light"
            onPress={() => setAnchor((prev) => shiftAnchor(view, prev, 1))}
            accessibilityRole="button"
            accessibilityLabel={t('parent.calendar.nav.next')}
            style={styles.navBtn}
          >
            <Text style={styles.navBtnText}>›</Text>
          </GlassPressable>
        </View>

        <GlassPressable
          haptic="selection"
          onPress={() => setAnchor(isoToLocalDate(todayIsoLocal()))}
          accessibilityRole="button"
          accessibilityLabel={t('parent.calendar.nav.today')}
          style={styles.todayBtn}
        >
          <Text style={styles.todayBtnText}>{t('parent.calendar.nav.today')}</Text>
        </GlassPressable>

        {view === 'month' ? (
          <>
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
          </>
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

        <SelectedDayEvents
          selectedIso={selectedIso}
          selectedEvents={selectedEvents}
          locale={locale}
          dayEmptyMessage={dayEmptyMessage}
        />
      </GlassPanel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1 },
  scroll: { gap: spacing.md, paddingBottom: spacing.lg },
  card: { padding: spacing.md, gap: spacing.sm },
  viewRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  viewBtn: {
    flex: 1,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
  },
  viewBtnActive: { backgroundColor: colors.primaryBrand },
  viewBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption,
    color: colors.textMuted,
  },
  viewBtnTextActive: { color: '#FFFFFF' },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  navBtn: {
    minWidth: touch.min,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  navBtnText: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  periodLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.semibold,
    fontSize: typeScale.link,
    color: colors.text,
  },
  todayBtn: {
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  todayBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.link,
    color: colors.primaryBrand,
  },
  weekHeader: { flexDirection: 'row', marginTop: spacing.sm },
  weekHeaderText: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption,
    color: colors.textMuted,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekStrip: { flexDirection: 'row', marginTop: spacing.sm, gap: spacing.sm },
  eventsSection: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  dayHeading: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.input,
    color: colors.text,
  },
  dayEmpty: {
    fontFamily: fonts.regular,
    fontSize: typeScale.link,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.sm,
  },
});
