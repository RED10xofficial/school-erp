import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { CalendarEvent } from '../lib/calendar-api';
import {
  type CalendarInstance,
  eventColor,
  formatIso,
  layoutAllDayBars,
  timezoneOffsetLabel,
  weekDayHeader,
  weekDays,
  isToday,
} from '../lib/calendar-display';

const START_HOUR = 7;
const END_HOUR = 21;
const ROW_HEIGHT = 48;
const TIME_COL = '3.25rem';

type CalendarTimeGridViewProps = {
  days: string[];
  instances: CalendarInstance[];
  locale: string;
  onDateClick: (iso: string) => void;
  onEventClick: (event: CalendarEvent) => void;
};

function formatHourLabel(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

function NowIndicator() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = START_HOUR * 60;
  const end = END_HOUR * 60;
  if (minutes < start || minutes > end) return null;

  const top = ((minutes - start) / 60) * ROW_HEIGHT;

  return (
    <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top }}>
      <div className="relative flex items-center">
        <span className="absolute -left-1.5 size-2.5 rounded-full bg-[#ea4335]" />
        <span className="h-0.5 w-full bg-[#ea4335]" />
      </div>
    </div>
  );
}

function CalendarTimeGridView({
  days,
  instances,
  locale,
  onDateClick,
  onEventClick,
}: CalendarTimeGridViewProps) {
  const { t } = useTranslation();
  const columnCount = days.length;
  const hours = useMemo(
    () => Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i),
    [],
  );
  const allDayBars = useMemo(() => layoutAllDayBars(instances, days), [days, instances]);
  const laneCount = allDayBars.reduce((max, bar) => Math.max(max, bar.lane + 1), 0);
  const allDayHeight = Math.max(28, laneCount * 26 + 8);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <div
        className="grid border-b border-border"
        style={{ gridTemplateColumns: `${TIME_COL} repeat(${columnCount}, minmax(0, 1fr))` }}
      >
        <div className="flex items-end justify-end p-1 text-[10px] leading-none text-muted-foreground">
          {timezoneOffsetLabel()}
        </div>
        {days.map((iso) => {
          const { dow, day } = weekDayHeader(iso, locale);
          const today = isToday(iso);
          return (
            <button
              key={iso}
              type="button"
              className="flex flex-col items-center gap-0.5 border-l border-border py-2 hover:bg-muted/30"
              onClick={() => onDateClick(iso)}
            >
              <span className="text-[11px] font-medium tracking-wide text-muted-foreground">{dow}</span>
              <span
                className={[
                  'inline-flex size-8 items-center justify-center rounded-full text-sm font-medium',
                  today ? 'bg-[#1a73e8] text-white' : 'text-foreground',
                ].join(' ')}
              >
                {day}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="grid border-b border-border"
        style={{ gridTemplateColumns: `${TIME_COL} repeat(${columnCount}, minmax(0, 1fr))` }}
      >
        <div className="flex items-start justify-end px-1 py-1 text-[10px] text-muted-foreground">
          {t('admin.calendar.allDay')}
        </div>
        <div
          className="relative grid border-l border-border"
          style={{
            gridColumn: `span ${columnCount}`,
            gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
            minHeight: allDayHeight,
          }}
        >
          {days.map((iso) => (
            <button
              key={iso}
              type="button"
              className="border-l border-border first:border-l-0 hover:bg-muted/20"
              onClick={() => onDateClick(iso)}
              aria-label={iso}
            />
          ))}
          {allDayBars.map((bar) => {
            const color = eventColor(bar.row.kind, bar.row.holiday_type);
            return (
              <button
                key={bar.row.instance_id}
                type="button"
                className={`absolute mx-0.5 truncate rounded-sm px-1.5 py-0.5 text-left text-[11px] font-medium text-[#202124] hover:brightness-95 ${bar.row.cancelled ? 'line-through opacity-60' : ''}`}
                style={{
                  top: bar.lane * 26 + 4,
                  left: `calc(${(bar.startCol / columnCount) * 100}% + 2px)`,
                  width: `calc(${(bar.span / columnCount) * 100}% - 4px)`,
                  backgroundColor: `${color}40`,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onEventClick(bar.row);
                }}
              >
                {bar.row.title}
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-h-[32rem] overflow-y-auto">
        <div
          className="grid"
          style={{ gridTemplateColumns: `${TIME_COL} repeat(${columnCount}, minmax(0, 1fr))` }}
        >
          <div className="relative">
            {hours.map((hour) => (
              <div
                key={hour}
                className="relative text-right text-[10px] text-muted-foreground"
                style={{ height: ROW_HEIGHT }}
              >
                <span className="absolute -top-2 right-1">{formatHourLabel(hour)}</span>
              </div>
            ))}
          </div>

          {days.map((iso) => (
            <div key={iso} className="relative border-l border-border">
              {hours.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  className="block w-full border-b border-border/70 hover:bg-[#1a73e8]/5"
                  style={{ height: ROW_HEIGHT }}
                  onClick={() => onDateClick(iso)}
                  aria-label={`${iso} ${formatHourLabel(hour)}`}
                />
              ))}
              {isToday(iso) ? <NowIndicator /> : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type CalendarRangeViewProps = {
  anchor: Date;
  instances: CalendarInstance[];
  locale: string;
  onDateClick: (iso: string) => void;
  onEventClick: (event: CalendarEvent) => void;
};

export function CalendarWeekView(props: CalendarRangeViewProps) {
  const days = weekDays(props.anchor);
  return <CalendarTimeGridView {...props} days={days} />;
}

export function CalendarDayView(props: CalendarRangeViewProps) {
  const iso = formatIso(props.anchor);
  return <CalendarTimeGridView {...props} days={[iso]} />;
}
