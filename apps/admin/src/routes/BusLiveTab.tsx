import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '../components/Badge';
import { BusMap, type MapMarker } from '../components/BusMap';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { PageEmpty, PageSurface } from '../components/PageLayout';
import { serviceStatusTone } from '../lib/bus-api';
import { busLiveApi, type LiveBus, type MapConfig } from '../lib/bus-trip-api';
import { OfficePhoneForm } from './BusBoardingTab';

const REFRESH_MS = 15_000;
const QUIET_MINUTES = 3;

const minutesSince = (iso: string) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));

/** F44 — every bus on one map, renewed while the page is open. */
export function BusLiveTab() {
  const { t } = useTranslation();
  const [map, setMap] = useState<MapConfig | null>(null);
  const [buses, setBuses] = useState<LiveBus[] | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    const res = await busLiveApi.live();
    setError(!res.ok);
    if (!res.ok) return;
    setBuses(res.body.data);
    setPhone(res.body.office_phone);
    // The same object when unchanged, so the map is not built again.
    setMap((old) => (old?.tiles === res.body.map.tiles ? old : res.body.map));
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const markers = useMemo(
    () =>
      (buses ?? []).flatMap((bus): MapMarker[] => {
        const trip = bus.trip?.running ? bus.trip : null;
        if (!trip) return [];
        return [
          ...trip.stops.flatMap((s): MapMarker[] =>
            s.location
              ? [
                  {
                    id: s.id,
                    place: s.location,
                    label: s.name,
                    kind: s.state === 'reached' || s.state === 'skipped' ? 'faded' : 'stop',
                  },
                ]
              : [],
          ),
          ...(trip.position
            ? [{ id: bus.id, place: trip.position, label: bus.name, kind: 'bus' as const, named: true }]
            : []),
        ];
      }),
    [buses],
  );

  async function end(bus: LiveBus) {
    const on = bus.trip?.boarding?.on ?? 0;
    const warning = on > 0 ? `${t('admin.bus.live.endOnBus', { count: on })} ` : '';
    if (!window.confirm(warning + t('admin.bus.live.endConfirm', { name: bus.name }))) return;
    await busLiveApi.endTrip(bus.id);
    await load();
  }

  return (
    <>
      {error ? <ErrorState message={t('admin.bus.live.error')} onRetry={() => void load()} /> : null}
      {map ? <BusMap config={map} markers={markers} label={t('admin.bus.live.map')} /> : null}
      {buses?.length === 0 ? <PageEmpty message={t('admin.bus.route.empty')} /> : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {(buses ?? []).map((bus) => (
          <PageSurface key={bus.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-text">{bus.name}</h2>
              <Badge tone={serviceStatusTone(bus.service_status)}>{t(`admin.bus.service.${bus.service_status}`)}</Badge>
            </div>
            <BusLine bus={bus} />
            {bus.trip?.running ? (
              <Button size="sm" variant="ghost" onClick={() => void end(bus)}>
                {t('admin.bus.live.end')}
              </Button>
            ) : null}
          </PageSurface>
        ))}
      </div>
      {buses ? <OfficePhoneForm value={phone} onSaved={() => void load()} /> : null}
    </>
  );
}

function BusLine({ bus }: { bus: LiveBus }) {
  const { t } = useTranslation();
  const trip = bus.trip;
  if (!trip) return <p className="text-sm text-text-muted">{t('admin.bus.live.notStarted')}</p>;
  const time = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
  if (!trip.running) {
    return (
      <p className="text-sm text-text-muted">
        {t(trip.ended_at ? 'admin.bus.live.ended' : 'admin.bus.live.timedOut', { time: time(trip.ended_at ?? trip.started_at) })}
      </p>
    );
  }
  const next = trip.stops.find((s) => s.state === 'next');
  const left = trip.stops.filter((s) => s.state === 'skipped').map((s) => s.name);
  const quiet = minutesSince(trip.position?.at ?? trip.started_at);
  return (
    <div className="space-y-1 text-sm text-text-muted">
      <p className="text-text">
        {next ? t('admin.bus.live.next', { name: next.name }) : t('admin.bus.live.allReached')}
        {trip.delay_minutes > 0 ? ` · ${t('admin.bus.live.late', { count: trip.delay_minutes })}` : ''}
      </p>
      {trip.boarding && trip.boarding.children > 0 ? (
        <p className="text-text">
          {t('admin.bus.live.boarding', { on: trip.boarding.on, off: trip.boarding.off, all: trip.boarding.children })}
          {trip.boarding.missed > 0 ? (
            <span className="text-error"> · {t('admin.bus.live.missed', { count: trip.boarding.missed })}</span>
          ) : null}
        </p>
      ) : null}
      {trip.boarding && trip.boarding.not_listed.length > 0 ? (
        <p className="text-warning">{t('admin.bus.live.notListed', { names: trip.boarding.not_listed.join(', ') })}</p>
      ) : null}
      {bus.status_note ? <p>{bus.status_note}</p> : null}
      {left.length > 0 ? <p>{t('admin.bus.live.leftOut', { names: left.join(', ') })}</p> : null}
      <p className={quiet >= QUIET_MINUTES ? 'text-warning' : undefined}>
        {!trip.position
          ? t('admin.bus.live.noPosition')
          : quiet === 0
            ? t('admin.bus.live.now')
            : t('admin.bus.live.seen', { count: quiet })}
      </p>
    </div>
  );
}
