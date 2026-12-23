import { FormEvent, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { timetableApi, weekdayName, type TimetableSettings } from '../lib/timetable-api';

const MAX_PERIODS = 15;
const PERIOD_MINUTES = 45;
const LAST_MINUTE = 23 * 60 + 59;

type Row = { key: string; id?: string; start: string; end: string };

function addMinutes(time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number);
  const total = Math.min(h * 60 + m + minutes, LAST_MINUTE);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function newRow(previousEnd: string | undefined): Row {
  const start = previousEnd || '09:00';
  return { key: crypto.randomUUID(), start, end: addMinutes(start, PERIOD_MINUTES) };
}

/** F34 — the school's working days and period times, shared by every class. */
export function TimetablePeriodsPanel({
  settings,
  onClose,
  onSaved,
}: {
  settings: TimetableSettings;
  onClose: () => void;
  onSaved: (settings: TimetableSettings) => void;
}) {
  const { t, i18n } = useTranslation();
  const [days, setDays] = useState(settings.days);
  const [rows, setRows] = useState<Row[]>(() =>
    settings.periods.length > 0 ? settings.periods.map((p) => ({ ...p, key: p.id })) : [newRow(undefined)],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function change(key: string, patch: Partial<Row>) {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const periods = rows
      .map(({ id, start, end }) => ({ id, start, end }))
      .sort((a, b) => a.start.localeCompare(b.start));
    if (days.length === 0) return setError('days');
    if (periods.some((p) => !p.start || !p.end || p.start >= p.end)) return setError('times');
    if (periods.some((p, i) => i > 0 && periods[i - 1]!.end > p.start)) return setError('overlap');
    setSaving(true);
    setError(null);
    const res = await timetableApi.saveSettings({ days, periods });
    setSaving(false);
    if (res.ok) onSaved(res.body);
    else setError('save');
  }

  return (
    <SidePanel
      title={t('admin.timetable.periods')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('admin.timetable.cancel')}
          </Button>
          <Button type="submit" form="timetable-periods" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="timetable-periods" className="flex flex-col gap-6" onSubmit={(e) => void handleSubmit(e)}>
        <p className="text-sm text-muted-foreground">{t('admin.timetable.periodsHint')}</p>
        {error ? <ErrorState message={t(`admin.timetable.error.${error}`)} /> : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-text">{t('admin.timetable.days')}</legend>
          {[1, 2, 3, 4, 5, 6, 7].map((day) => (
            <label key={day} className="flex min-h-9 items-center gap-3 text-sm text-text">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={days.includes(day)}
                onChange={(e) => {
                  setDays((prev) => (e.target.checked ? [...prev, day] : prev.filter((d) => d !== day)));
                  setError(null);
                }}
              />
              {weekdayName(day, i18n.language)}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-4">
          {rows.map((row, index) => (
            <fieldset key={row.key} className="flex items-end gap-3">
              <legend className="mb-2 text-sm font-medium text-text">
                {t('admin.timetable.period', { number: index + 1 })}
              </legend>
              <Input
                id={`start-${row.key}`}
                label={t('admin.timetable.start')}
                type="time"
                required
                value={row.start}
                onChange={(e) => change(row.key, { start: e.target.value })}
              />
              <Input
                id={`end-${row.key}`}
                label={t('admin.timetable.end')}
                type="time"
                required
                value={row.end}
                onChange={(e) => change(row.key, { end: e.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                aria-label={t('admin.timetable.removePeriod', { number: index + 1 })}
                onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="secondary"
            disabled={rows.length >= MAX_PERIODS}
            onClick={() => setRows((prev) => [...prev, newRow(prev.at(-1)?.end)])}
          >
            <Plus className="mr-2 size-4" aria-hidden />
            {t('admin.timetable.addPeriod')}
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}
