import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Bus, Check, Clock, MapPin, Route } from 'lucide-react';

import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { useShareLocation } from '../hooks/useShareLocation';
import { setLocale } from '../i18n';
import type { ApiResult } from '../lib/request';
import { driverApi, type DriverBus, type DriverReport, type TripDirection } from '../lib/bus-trip-api';

const LATE_MINUTES = [10, 20, 30, 45];
const BIG = 'h-auto min-h-14 w-full gap-2 whitespace-normal py-3 text-lg';

/** The key is after the "#", so it is never sent to a server or written to its logs. */
const keyFromLink = () => window.location.hash.slice(1);

/**
 * F44 — the driver's page, opened from the route's private link. No account and no children's
 * names: a phone left on the dashboard can be read by anyone.
 */
export function DriverPage() {
  const { t, i18n } = useTranslation();
  const [key, setKey] = useState(keyFromLink);
  const api = useMemo(() => driverApi(key), [key]);
  const [bus, setBus] = useState<DriverBus | null>(null);
  const [badLink, setBadLink] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const changed = () => setKey(keyFromLink());
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);

  const take = useCallback((res: ApiResult<DriverBus>): boolean => {
    if (res.ok) {
      setBus(res.body);
      setBadLink(false);
    } else if (res.status === 401) setBadLink(true);
    return res.ok;
  }, []);

  const load = useCallback(async () => setError(!take(await api.get())), [api, take]);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: Promise<ApiResult<DriverBus>>) => {
    setBusy(true);
    const res = await action;
    setError(!take(res));
    // The office ended the trip, or it ran out of time.
    if (!res.ok && res.status === 409) void load();
    setBusy(false);
    return res.ok;
  };

  const trip = bus?.trip ?? null;
  const share = useShareLocation(Boolean(trip) && !badLink, async (position) => {
    const res = await api.position(position);
    if (!res.ok && res.status === 409) void load();
    return take(res);
  });

  return (
    <main className="mx-auto min-h-dvh max-w-lg space-y-5 px-4 py-5 text-base">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-text-muted">
            <Bus className="size-5" aria-hidden />
            {t('driver.title')}
          </p>
          <h1 className="text-2xl font-semibold text-text">{bus && !badLink ? bus.route.name : ''}</h1>
        </div>
        <Button variant="ghost" onClick={() => setLocale(i18n.language === 'ml' ? 'en' : 'ml')}>
          {i18n.language === 'ml' ? 'English' : 'മലയാളം'}
        </Button>
      </header>

      {badLink ? (
        <ErrorState message={t('driver.badLink')} />
      ) : (
        <>
          {error ? <ErrorState message={t('driver.error')} onRetry={() => void load()} /> : null}
          {!bus ? (
            error ? null : <p className="text-text-muted">{t('driver.loading')}</p>
          ) : trip ? (
            <OnTheRoad
              bus={bus}
              busy={busy}
              share={share}
              onReached={(id) => void run(api.reached(id))}
              onReport={(report) => run(api.report(report))}
              onEnd={() => {
                if (window.confirm(t('driver.endConfirm'))) void run(api.end());
              }}
            />
          ) : (
            <BeforeTrip bus={bus} busy={busy} onStart={(direction) => void run(api.start(direction))} />
          )}
        </>
      )}
    </main>
  );
}

function BeforeTrip({
  bus,
  busy,
  onStart,
}: {
  bus: DriverBus;
  busy: boolean;
  onStart: (direction: TripDirection) => void;
}) {
  const { t } = useTranslation();
  const first: TripDirection = new Date().getHours() < 12 ? 'morning' : 'afternoon';
  if (bus.stop_count === 0) return <p className="text-text">{t('driver.noStops')}</p>;
  return (
    <section className="space-y-3">
      <p className="text-text">{t('driver.startHint')}</p>
      {([first, first === 'morning' ? 'afternoon' : 'morning'] as const).map((direction, i) => (
        <Button
          key={direction}
          className={BIG}
          variant={i === 0 ? 'default' : 'ghost'}
          disabled={busy}
          onClick={() => onStart(direction)}
        >
          {t(`driver.start.${direction}`)}
        </Button>
      ))}
      <p className="text-sm text-text-muted">{t('driver.privacy')}</p>
    </section>
  );
}

function OnTheRoad({
  bus,
  busy,
  share,
  onReached,
  onReport,
  onEnd,
}: {
  bus: DriverBus;
  busy: boolean;
  share: ReturnType<typeof useShareLocation>;
  onReached: (stopId: string) => void;
  onReport: (report: DriverReport) => Promise<boolean>;
  onEnd: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'late' | 'route' | null>(null);
  const trip = bus.trip!;
  const next = trip.stops.find((s) => s.state === 'next');
  const coming = trip.stops.filter((s) => s.state !== 'reached');
  const [left, setLeft] = useState<string[]>([]);
  const status = bus.route.service_status;

  const report = async (body: DriverReport) => {
    if (await onReport(body)) setOpen(null);
  };

  return (
    <>
      <p
        role="status"
        className={`rounded-md px-4 py-3 ${
          share.state === 'sharing' ? 'bg-success-muted text-success' : 'bg-warning-muted text-warning'
        }`}
      >
        <span className="font-medium">{t(`driver.share.${share.state}`)}</span>{' '}
        {share.sentAt ? t('driver.share.last', { time: share.sentAt.toTimeString().slice(0, 5) }) : null}
        <span className="mt-1 block text-sm">{t('driver.share.keepOpen')}</span>
      </p>

      <section className="space-y-3 rounded-lg border border-border bg-surface-elevated p-4">
        {next ? (
          <>
            <p className="text-text-muted">{t('driver.next')}</p>
            <h2 className="text-2xl font-semibold text-text">{next.name}</h2>
            <p className="text-text">
              {next.time ? `${next.time} · ` : ''}
              {t('driver.children', { count: next.children })}
            </p>
            <Button className={BIG} disabled={busy} onClick={() => onReached(next.id)}>
              <MapPin className="size-5" aria-hidden />
              {t('driver.reached')}
            </Button>
            {next.location ? <p className="text-sm text-text-muted">{t('driver.reachedHint')}</p> : null}
          </>
        ) : (
          <h2 className="text-xl font-semibold text-text">{t('driver.allReached')}</h2>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text">{t('driver.tell')}</h2>
        {status !== 'normal' ? (
          <p className="rounded-md bg-warning-muted px-4 py-3 text-warning">
            {t('driver.told', { status: t(`admin.bus.service.${status}`) })}
            {bus.route.status_minutes ? ` · ${t('driver.minutes', { count: bus.route.status_minutes })}` : ''}
          </p>
        ) : null}
        <Button className={BIG} variant="ghost" aria-expanded={open === 'late'} onClick={() => setOpen(open === 'late' ? null : 'late')}>
          <Clock className="size-5" aria-hidden />
          {t('driver.late')}
        </Button>
        {open === 'late' ? (
          <div className="grid grid-cols-2 gap-2">
            {LATE_MINUTES.map((minutes) => (
              <Button key={minutes} className={BIG} disabled={busy} onClick={() => void report({ kind: 'late', minutes })}>
                {t('driver.minutes', { count: minutes })}
              </Button>
            ))}
          </div>
        ) : null}
        <Button
          className={BIG}
          variant="ghost"
          aria-expanded={open === 'route'}
          onClick={() => {
            setLeft(trip.stops.filter((s) => s.state === 'skipped').map((s) => s.id));
            setOpen(open === 'route' ? null : 'route');
          }}
        >
          <Route className="size-5" aria-hidden />
          {t('driver.routeChanged')}
        </Button>
        {open === 'route' ? (
          <fieldset className="space-y-2 rounded-lg border border-border p-4">
            <legend className="px-1 text-text">{t('driver.leftOut')}</legend>
            {coming.map((stop) => (
              <label key={stop.id} className="flex min-h-12 items-center gap-3 text-lg text-text">
                <input
                  type="checkbox"
                  className="size-6"
                  checked={left.includes(stop.id)}
                  onChange={(e) =>
                    setLeft(e.target.checked ? [...left, stop.id] : left.filter((id) => id !== stop.id))
                  }
                />
                {stop.name}
              </label>
            ))}
            <Button className={BIG} disabled={busy} onClick={() => void report({ kind: 'route_changed', skipped: left })}>
              {t('driver.send')}
            </Button>
          </fieldset>
        ) : null}
        <Button
          className={BIG}
          variant="destructive"
          disabled={busy || status === 'breakdown'}
          onClick={() => {
            if (window.confirm(t('driver.breakdownConfirm'))) void report({ kind: 'breakdown' });
          }}
        >
          <AlertTriangle className="size-5" aria-hidden />
          {t('driver.breakdown')}
        </Button>
        {status !== 'normal' ? (
          <Button className={BIG} variant="ghost" disabled={busy} onClick={() => void report({ kind: 'normal' })}>
            <Check className="size-5" aria-hidden />
            {t('driver.normal')}
          </Button>
        ) : null}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold text-text">{t('driver.stops')}</h2>
        <ol className="divide-y divide-border rounded-lg border border-border">
          {trip.stops.map((stop) => (
            <li key={stop.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className={stop.state === 'next' ? 'font-semibold text-text' : 'text-text-muted'}>
                {stop.time ? `${stop.time} ` : ''}
                {stop.name}
              </span>
              {stop.state === 'ahead' ? null : (
                <span className="text-sm text-text-muted">{t(`bus.stopState.${stop.state}`)}</span>
              )}
            </li>
          ))}
        </ol>
      </section>

      <Button className={BIG} variant="ghost" disabled={busy} onClick={onEnd}>
        {t('driver.end')}
      </Button>
    </>
  );
}
