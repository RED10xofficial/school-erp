import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { PageEmpty, PageSurface } from '../components/PageLayout';
import { toLocalIsoDate } from '../lib/utils';
import type { BusRoute } from '../lib/bus-api';
import { busLiveApi, type BoardingRow } from '../lib/bus-trip-api';

const REFRESH_MS = 20_000;
const TONE = { on: 'default', off: 'success', missed: 'error', none: 'muted' } as const;
const clock = (iso: string | null | undefined) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '–');

/** F51 — who got on and off, for one bus on one day. Kept for 30 days. */
export function BusBoardingTab({ routes }: { routes: BusRoute[] }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState('');
  const [date, setDate] = useState(() => toLocalIsoDate(new Date()));
  const [rows, setRows] = useState<BoardingRow[] | null>(null);
  const [error, setError] = useState<'range' | 'load' | null>(null);
  const routeId = chosen || routes[0]?.id || '';

  const load = useCallback(async () => {
    if (!routeId) return;
    const res = await busLiveApi.boarding(routeId, date);
    setError(res.ok ? null : res.status === 422 ? 'range' : 'load');
    setRows(res.ok ? res.body.data : null);
  }, [routeId, date]);

  useEffect(() => {
    void load();
    if (date !== toLocalIsoDate(new Date())) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, date]);

  if (routes.length === 0) return <PageEmpty message={t('admin.bus.route.empty')} />;
  return (
    <>
      <PageSurface className="grid gap-4 p-4 sm:grid-cols-2">
        <FieldSelect
          label={t('admin.bus.boarding.route')}
          value={routeId}
          onChange={setChosen}
          options={routes.map((r) => ({ value: r.id, label: r.name }))}
        />
        <DatePickerField label={t('admin.bus.boarding.date')} value={date} onChange={setDate} />
      </PageSurface>
      {error ? (
        <ErrorState
          message={t(error === 'range' ? 'admin.bus.boarding.range' : 'admin.bus.error.load')}
          onRetry={error === 'load' ? () => void load() : undefined}
        />
      ) : null}
      {rows?.length === 0 ? <PageEmpty message={t('admin.bus.boarding.empty')} /> : null}
      {(['morning', 'afternoon'] as const).map((direction) => {
        const trip = (rows ?? []).filter((r) => r.direction === direction);
        return trip.length > 0 ? <Trip key={direction} direction={direction} rows={trip} /> : null;
      })}
    </>
  );
}

function Trip({ direction, rows }: { direction: 'morning' | 'afternoon'; rows: BoardingRow[] }) {
  const { t } = useTranslation();
  return (
    <PageSurface className="overflow-x-auto p-4">
      <h2 className="text-lg font-semibold text-text">{t(`admin.bus.boarding.${direction}`)}</h2>
      <table className="mt-3 w-full text-left text-sm">
        <thead className="text-text-muted">
          <tr>
            {(['child', 'stop', 'state', 'on', 'off'] as const).map((col) => (
              <th key={col} className="py-2 pr-4 font-medium">
                {t(`admin.bus.boarding.col.${col}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ student, stop_name, ride, expected }) => {
            const state = ride?.state ?? 'none';
            return (
              <tr key={student.id} className="border-t border-border">
                <td className="py-2 pr-4 text-text">
                  {student.name}{' '}
                  <span className="text-text-muted">
                    {student.class_name} {student.division_name}
                  </span>
                </td>
                <td className="py-2 pr-4">{stop_name ?? '–'}</td>
                <td className="py-2 pr-4">
                  <Badge tone={TONE[state]}>
                    {t(`admin.bus.boarding.state.${state === 'none' && !expected ? 'away' : state}`)}
                  </Badge>
                </td>
                <td className="py-2 pr-4 tabular-nums">{clock(ride?.on_at)}</td>
                <td className="py-2 pr-4 tabular-nums">{clock(ride?.off_at)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </PageSurface>
  );
}

/** F51 — the number behind "Call the office" on the drivers' pages. */
export function OfficePhoneForm({ value, onSaved }: { value: string | null; onSaved: () => void }) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState(value ?? '');
  const [state, setState] = useState<'saved' | 'error' | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const res = await busLiveApi.saveOfficePhone(phone);
    setState(res.ok ? 'saved' : 'error');
    if (res.ok) onSaved();
  }

  return (
    <PageSurface className="p-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => void save(e)}>
        <label className="min-w-0 flex-1 text-sm text-text">
          {t('admin.bus.officePhone.label')}
          <input
            type="tel"
            className="mt-1 block h-10 w-64 rounded-md border border-border bg-surface-elevated px-3 text-text"
            value={phone}
            maxLength={20}
            onChange={(e) => {
              setPhone(e.target.value);
              setState(null);
            }}
          />
          <span className="mt-1 block text-text-muted">{t('admin.bus.officePhone.hint')}</span>
        </label>
        <Button type="submit" variant="secondary">
          {t('admin.bus.officePhone.save')}
        </Button>
      </form>
      {state ? (
        <p role="status" className={`mt-2 text-sm ${state === 'saved' ? 'text-success' : 'text-error'}`}>
          {t(`admin.bus.officePhone.${state}`)}
        </p>
      ) : null}
    </PageSurface>
  );
}
