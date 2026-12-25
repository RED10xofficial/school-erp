import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Skeleton } from '@/components/ui/skeleton';
import type { CalendarEvent } from '../lib/calendar-api';
import { CalendarDayView, CalendarWeekView } from './CalendarTimeGridView';
import {
  type CalendarInstance,
  type CalendarView,
  eventColor,
  eventsForDate,
  expandCalendarEvents,
  isSameMonth,
  isToday,
  monthGridDays,
  periodLabel,
  rangeForView,
  shiftAnchor,
  weekdayLabels,
} from '../lib/calendar-display';

type AdminCalendarGridProps = {
  events: CalendarEvent[];
  onDateClick: (isoDate: string) => void;
  onEventClick: (event: CalendarEvent) => void;
};

const VIEWS: CalendarView[] = ['month', 'week', 'day'];
const MAX_MONTH_CHIPS = 3;
const WEEKDAY_COUNT = 7;
const MONTH_CELL_COUNT = 42;

export function CalendarGridSkeleton() {
  return (
    <div className="rounded-card border border-border bg-surface-elevated p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 w-16" />
        <Skeleton className="h-9 w-9" />
        <Skeleton className="h-9 w-9" />
        <Skeleton className="h-6 w-36 sm:ml-2" />
        <div className="ml-auto flex gap-1 rounded-md border border-border p-0.5">
          <Skeleton className="h-7 w-14" />
          <Skeleton className="h-7 w-12" />
          <Skeleton className="h-7 w-10" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-160 grid-cols-7 border-b border-border">
          {Array.from({ length: WEEKDAY_COUNT }, (_, index) => (
            <div key={index} className="flex justify-center px-2 py-2">
              <Skeleton className="h-3 w-8" />
            </div>
          ))}
        </div>
        <div className="grid min-w-160 grid-cols-7">
          {Array.from({ length: MONTH_CELL_COUNT }, (_, index) => (
            <div key={index} className="min-h-24 border-b border-r border-border p-1">
              <Skeleton className="mb-1 size-7 rounded-full" />
              {index % 5 === 1 ? <Skeleton className="h-4 w-full" /> : null}
              {index % 8 === 3 ? <Skeleton className="mt-0.5 h-4 w-3/4" /> : null}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        {Array.from({ length: 4 }, (_, index) => (
          <span key={index} className="inline-flex items-center gap-1">
            <Skeleton className="size-2.5 rounded-full" />
            <Skeleton className="h-3 w-24" />
          </span>
        ))}
      </div>
    </div>
  );
}

function EventChip({
  row,
  onEventClick,
}: {
  row: CalendarInstance;
  onEventClick: (event: CalendarEvent) => void;
}) {
  return (
    <button
      type="button"
      className={`block w-full truncate rounded px-1 py-0.5 text-left text-[11px] font-medium text-white hover:opacity-90 ${row.cancelled ? 'line-through opacity-60' : ''}`}
      style={{ backgroundColor: eventColor(row.kind, row.holiday_type) }}
      onClick={(e) => {
        e.stopPropagation();
        onEventClick(row);
      }}
    >
      {row.title}
    </button>
  );
}

function MonthView({
  anchor,
  instances,
  locale,
  onDateClick,
  onEventClick,
}: {
  anchor: Date;
  instances: CalendarInstance[];
  locale: string;
  onDateClick: (iso: string) => void;
  onEventClick: (event: CalendarEvent) => void;
}) {
  const days = monthGridDays(anchor);
  const headers = weekdayLabels(locale);

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-160 grid-cols-7 border-b border-border text-xs font-medium text-muted-foreground">
        {headers.map((label) => (
          <div key={label} className="px-2 py-2 text-center">
            {label}
          </div>
        ))}
      </div>
      <div className="grid min-w-160 grid-cols-7">
        {days.map((iso) => {
          const dayEvents = eventsForDate(instances, iso);
          const inMonth = isSameMonth(iso, anchor);
          const today = isToday(iso);
          const dayNum = parseIsoDay(iso);

          return (
            <button
              key={iso}
              type="button"
              className="min-h-24 border-b border-r border-border p-1 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onDateClick(iso)}
            >
              <span
                className={[
                  'mb-1 inline-flex size-7 items-center justify-center rounded-full text-sm',
                  today ? 'bg-primary font-semibold text-primary-foreground' : '',
                  !inMonth ? 'text-muted-foreground/50' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {dayNum}
              </span>
              <div className="flex flex-col gap-0.5">
                {dayEvents.slice(0, MAX_MONTH_CHIPS).map((row) => (
                  <EventChip key={row.instance_id} row={row} onEventClick={onEventClick} />
                ))}
                {dayEvents.length > MAX_MONTH_CHIPS ? (
                  <span className="px-1 text-[10px] text-muted-foreground">
                    +{dayEvents.length - MAX_MONTH_CHIPS}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function parseIsoDay(iso: string): number {
  return Number(iso.slice(8, 10));
}

export function AdminCalendarGrid({ events, onDateClick, onEventClick }: AdminCalendarGridProps) {
  const { t, i18n } = useTranslation();
  const [anchor, setAnchor] = useState(() => new Date());
  const [view, setView] = useState<CalendarView>('month');

  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';
  const range = useMemo(() => rangeForView(view, anchor), [anchor, view]);
  const instances = useMemo(
    () => expandCalendarEvents(events, range.start, range.end),
    [events, range.end, range.start],
  );

  const viewLabel: Record<CalendarView, string> = {
    month: t('admin.calendar.view.month'),
    week: t('admin.calendar.view.week'),
    day: t('admin.calendar.view.day'),
  };

  return (
    <div className="rounded-card border border-border bg-surface-elevated p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
          onClick={() => setAnchor(new Date())}
        >
          {t('admin.calendar.nav.today')}
        </button>
        <button
          type="button"
          className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
          onClick={() => setAnchor((prev) => shiftAnchor(view, prev, -1))}
          aria-label={t('admin.calendar.nav.prev')}
        >
          ‹
        </button>
        <button
          type="button"
          className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted"
          onClick={() => setAnchor((prev) => shiftAnchor(view, prev, 1))}
          aria-label={t('admin.calendar.nav.next')}
        >
          ›
        </button>
        <h2 className="text-base font-semibold sm:ml-2">{periodLabel(view, anchor, locale)}</h2>
        <div className="ml-auto flex gap-1 rounded-md border border-border p-0.5">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              className="rounded px-2.5 py-1 text-xs font-medium hover:bg-muted data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
              data-active={view === v}
              onClick={() => setView(v)}
            >
              {viewLabel[v]}
            </button>
          ))}
        </div>
      </div>

      {view === 'month' ? (
        <MonthView
          anchor={anchor}
          instances={instances}
          locale={locale}
          onDateClick={onDateClick}
          onEventClick={onEventClick}
        />
      ) : null}
      {view === 'week' ? (
        <CalendarWeekView
          anchor={anchor}
          instances={instances}
          locale={locale}
          onDateClick={onDateClick}
          onEventClick={onEventClick}
        />
      ) : null}
      {view === 'day' ? (
        <CalendarDayView
          anchor={anchor}
          instances={instances}
          locale={locale}
          onDateClick={onDateClick}
          onEventClick={onEventClick}
        />
      ) : null}

      <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-full bg-[#0d6b5c]" />
          {t('admin.calendar.legend.event')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-full bg-[#b42318]" />
          {t('admin.calendar.legend.government')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-full bg-warning" />
          {t('admin.calendar.legend.schoolHoliday')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-full bg-secondary" />
          {t('admin.calendar.legend.special')}
        </span>
      </div>
    </div>
  );
}
