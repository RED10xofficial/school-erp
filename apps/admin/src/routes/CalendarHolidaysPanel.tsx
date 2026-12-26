import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { Input } from '@/components/ui/input';
import { calendarApi, eventError, type CalendarEvent, type HolidayYear } from '../lib/calendar-api';
import { schoolToday, weekDayHeader } from '../lib/calendar-display';

type Props = { onClose: () => void; onAdded: (events: CalendarEvent[]) => void };
type Choice = { chosen: boolean; date: string };

/** Ready to add: everything with a date, except those the moon can still move. */
const startChoices = (year: HolidayYear | undefined): Record<string, Choice> =>
  Object.fromEntries(
    (year?.holidays ?? []).map((h) => [h.key, { chosen: !!h.date && !h.moon && !h.on_calendar, date: h.date ?? '' }]),
  );

/** F58 — the office ticks Kerala's holidays and corrects any date before families see them. */
export function CalendarHolidaysPanel({ onClose, onAdded }: Props) {
  const { t, i18n } = useTranslation();
  const [years, setYears] = useState<HolidayYear[] | null>(null);
  const [yearNo, setYearNo] = useState(0);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ml = i18n.language === 'ml';
  const locale = ml ? 'ml-IN' : 'en-GB';
  const year = years?.find((y) => y.year === yearNo);

  function choose(next: HolidayYear | undefined) {
    setYearNo(next?.year ?? 0);
    setChoices(startChoices(next));
    setError(null);
  }

  function load() {
    setFailed(false);
    void calendarApi.holidays().then((res) => {
      if (!res.ok) return setFailed(true);
      setYears(res.body.data);
      choose(res.body.data[0]);
    });
  }
  useEffect(load, []);

  const chosen = (year?.holidays ?? []).filter((h) => !h.on_calendar && choices[h.key]?.chosen);

  async function add() {
    if (chosen.some((h) => !choices[h.key]!.date)) return setError(t('admin.calendar.holidays.noDate'));
    setBusy(true);
    setError(null);
    const res = await calendarApi.addHolidays(yearNo, chosen.map((h) => ({ key: h.key, date: choices[h.key]!.date })));
    setBusy(false);
    if (!res.ok) return setError(t(eventError(res.body.error?.code, 'create')));
    onAdded(res.body.data);
  }

  const change = (key: string, next: Partial<Choice>) =>
    setChoices((prev) => ({ ...prev, [key]: { ...prev[key]!, ...next } }));

  return (
    <SidePanel
      title={t('admin.calendar.holidays.title')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={error} /> : null}
          <SidePanelFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('common.close')}
            </Button>
            <Button type="button" disabled={busy || chosen.length === 0} onClick={() => void add()}>
              {t('admin.calendar.holidays.add', { count: chosen.length })}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      {failed ? <ErrorState message={t('admin.calendar.error.load')} onRetry={load} /> : null}
      {!years && !failed ? <p role="status">{t('admin.calendar.loading')}</p> : null}
      {year ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {t(year.complete ? 'admin.calendar.holidays.hint' : 'admin.calendar.holidays.hintUnknown', { year: year.year })}
          </p>
          {years!.length > 1 ? (
            <FieldSelect
              label={t('admin.calendar.holidays.year')}
              value={String(yearNo)}
              onChange={(value) => choose(years!.find((y) => String(y.year) === value))}
              options={years!.map((y) => ({ value: String(y.year), label: String(y.year) }))}
            />
          ) : null}
          <ul className="flex flex-col divide-y divide-border">
            {year.holidays.map((h) => {
              const { chosen: ticked, date } = choices[h.key] ?? { chosen: false, date: '' };
              const name = ml ? h.ml : h.en;
              return (
                <li key={h.key} className="flex flex-col gap-2 py-3">
                  <label className="flex items-center gap-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={h.on_calendar || ticked}
                      disabled={h.on_calendar}
                      onChange={(e) => change(h.key, { chosen: e.target.checked })}
                    />
                    <span className="min-w-0 flex-1">{name}</span>
                    {h.on_calendar ? <Badge tone="success">{t('admin.calendar.holidays.added')}</Badge> : null}
                  </label>
                  {h.on_calendar ? null : (
                    <div className="flex flex-wrap items-center gap-2 pl-7 text-sm text-muted-foreground">
                      <Input
                        type="date"
                        className="w-40"
                        aria-label={t('admin.calendar.holidays.dateOf', { name })}
                        value={date}
                        min={schoolToday()}
                        max={`${year.year}-12-31`}
                        onChange={(e) => change(h.key, { date: e.target.value, chosen: !!e.target.value })}
                      />
                      {date ? <span>{weekDayHeader(date, locale).dow}</span> : null}
                      {h.moon ? <Badge tone="warning">{t('admin.calendar.holidays.moon')}</Badge> : null}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </SidePanel>
  );
}
