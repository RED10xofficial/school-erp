import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Bus, Check, ChevronDown, Clock, MapPin, Route } from 'lucide-react';

import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { useDriverBus, type Sent } from '../hooks/useDriverBus';
import { useShareLocation } from '../hooks/useShareLocation';
import { setLocale } from '../i18n';
import { showDate } from '../lib/bus-fleet-api';
import {
  SCHOOL,
  type DriverBus,
  type DriverReport,
  type DriverStop,
  type TripDirection,
} from '../lib/bus-trip-api';
import { DriverChildList } from './DriverChildList';
import { DriverLeave } from './DriverLeave';
import { DriverSos } from './DriverSos';

const LATE_MINUTES = [10, 20, 30, 45];
const BIG = 'h-auto min-h-14 w-full gap-2 whitespace-normal py-3 text-lg';

/** The key is after the "#", so it is never sent to a server or written to its logs. */
const keyFromLink = () => window.location.hash.slice(1);

/**
 * F44 — the driver's page, opened from the route's private link, without an account. Children's
 * names and classes are only here during a trip (F51); the office can replace the link at any time.
 */
export function DriverPage() {
  const [key, setKey] = useState(keyFromLink);

  useEffect(() => {
    const changed = () => setKey(keyFromLink());
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  useEffect(() => void keepPageOnPhone(), []);

  // A new link starts afresh, with nothing of the old one.
  return <DriverBusPage key={key} link={key} />;
}

/** F60 — the page opens again without internet. Where the browser cannot do that, nothing else changes. */
async function keepPageOnPhone() {
  try {
    if (!navigator.serviceWorker) return;
    await navigator.serviceWorker.register('/driver-sw.js', { scope: '/driver' });
    const { active } = await navigator.serviceWorker.ready;
    const parts = performance.getEntriesByType('resource').map((entry) => entry.name);
    if (navigator.onLine) active?.postMessage([window.location.pathname, ...parts]);
  } catch {
    // Private windows have no such place.
  }
}

function DriverBusPage({ link }: { link: string }) {
  const { t, i18n } = useTranslation();
  const { api, bus, badLink, error, busy, waiting, lost, clearLost, load, take, run, act } = useDriverBus(link);

  const trip = bus?.trip ?? null;
  const share = useShareLocation(Boolean(trip) && !badLink, async (position) => {
    const res = await api.position(position);
    if (!res.ok && res.status === 409 && waiting === 0) void load();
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
          {waiting > 0 ? (
            <p role="status" className="rounded-md bg-warning-muted px-4 py-3 text-warning">
              <span className="font-medium">{t('driver.offline.waiting', { count: waiting })}</span>
              <span className="mt-1 block text-sm">{t('driver.offline.hint')}</span>
            </p>
          ) : null}
          {lost ? (
            <div role="alert" className="space-y-2 rounded-md bg-error-muted px-4 py-3 text-error">
              <p>{t('driver.offline.lost')}</p>
              <Button variant="ghost" onClick={clearLost}>
                {t('driver.offline.lostOk')}
              </Button>
            </div>
          ) : null}
          {bus?.access === 'drive' ? (
            <DriverSos
              bus={bus}
              place={share.place}
              onSos={async (position) => take(await api.sos(position))}
              onCancel={() => run(api.cancelSos())}
            />
          ) : null}
          {!bus ? (
            error ? null : <p className="text-text-muted">{t('driver.loading')}</p>
          ) : trip ? (
            <OnTheRoad
              bus={bus}
              busy={busy}
              share={share}
              onReached={(id) => void act({ path: 'reached', body: { stop_id: id } })}
              onReport={(body) => act({ path: 'report', body })}
              onList={(place, ticked) => act({ path: 'list', body: { place, ticked } })}
              onEnd={(allOff) => void act({ path: 'end', body: { all_off: allOff } })}
            />
          ) : (
            <>
              {bus.access !== 'drive' && bus.relief_days ? (
                <p className="rounded-md bg-warning-muted px-4 py-3 text-lg text-warning">
                  {t(`driver.relief.${bus.access}`, {
                    from: showDate(bus.relief_days.from, i18n.language),
                    to: showDate(bus.relief_days.to, i18n.language),
                  })}
                </p>
              ) : waiting > 0 ? null : (
                <BeforeTrip bus={bus} busy={busy} onStart={(direction) => void run(api.start(direction))} />
              )}
              {bus.leaves ? (
                <DriverLeave
                  leaves={bus.leaves}
                  busy={busy}
                  onAsk={(from, to) => run(api.askLeave(from, to))}
                  onCancel={(id) => run(api.cancelLeave(id))}
                />
              ) : null}
              <p className="text-sm text-text-muted">{t('driver.privacy')}</p>
              <p className="text-sm text-text-muted">{t('driver.privacy.record')}</p>
            </>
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
    </section>
  );
}

function OnTheRoad({
  bus,
  busy,
  share,
  onReached,
  onReport,
  onList,
  onEnd,
}: {
  bus: DriverBus;
  busy: boolean;
  share: ReturnType<typeof useShareLocation>;
  onReached: (stopId: string) => void;
  onReport: (report: DriverReport) => Promise<Sent>;
  onList: (place: string, ticked: string[]) => Promise<Sent>;
  onEnd: (allOff: boolean) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'late' | 'route' | null>(null);
  const trip = bus.trip!;
  const next = trip.stops.find((s) => s.state === 'next');
  const coming = trip.stops.filter((s) => s.state !== 'reached');
  const [left, setLeft] = useState<string[]>([]);
  const status = bus.route.service_status;
  const morning = trip.direction === 'morning';
  const everyone = trip.stops.flatMap((s) => s.children);
  const atSchool = !morning && everyone.length > 0;
  /** The bus has been there, but the driver has not said who got on or off. */
  const unsent = trip.stops.filter(
    (s) => s.state === 'reached' && !s.listed && s.children.some((c) => (morning ? c.expected : c.state === 'on')),
  );
  const list = (stop: DriverStop) => (
    <DriverChildList
      key={stop.id}
      title={t(morning ? 'driver.list.on' : 'driver.list.off', { stop: stop.name })}
      drop={!morning}
      reached={stop.state === 'reached'}
      children={stop.children}
      busy={busy}
      onSend={(ticked) => onList(stop.id, ticked)}
    />
  );
  const schoolList = (
    <DriverChildList
      key={SCHOOL}
      title={t('driver.list.school')}
      drop={false}
      reached
      children={everyone}
      busy={busy}
      onSend={(ticked) => onList(SCHOOL, ticked)}
    />
  );

  function end() {
    const missing = unsent.length > 0 ? `${t('driver.end.unsent', { names: unsent.map((s) => s.name).join(', ') })} ` : '';
    const arrive = morning && trip.on_bus > 0;
    const question = arrive ? t('driver.end.arriveConfirm', { count: trip.on_bus }) : t('driver.endConfirm');
    if (window.confirm(missing + question)) onEnd(arrive);
  }

  const report = async (body: DriverReport) => {
    if ((await onReport(body)) !== 'failed') setOpen(null);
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
        <span className="mt-1 block text-sm">
          {t(share.state === 'offline' ? 'driver.offline.tapStops' : 'driver.share.keepOpen')}
        </span>
      </p>

      {atSchool && !trip.school_listed ? schoolList : null}
      {unsent.map(list)}

      <section className="space-y-3 rounded-lg border border-border bg-surface-elevated p-4">
        {next ? (
          <>
            <p className="text-text-muted">{t('driver.next')}</p>
            <h2 className="text-2xl font-semibold text-text">{next.name}</h2>
            <p className="text-text">
              {next.time ? `${next.time} · ` : ''}
              {t('driver.children', { count: next.children.filter((c) => (morning ? c.expected : c.state === 'on' || (!trip.school_listed && c.expected))).length })}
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
        <p className="mb-2 text-text-muted">{t('driver.list.change')}</p>
        <ol className="divide-y divide-border rounded-lg border border-border">
          {atSchool && trip.school_listed ? (
            <li>
              <StopRow name={t('driver.list.atSchool')} state={null} strong={false}>
                {schoolList}
              </StopRow>
            </li>
          ) : null}
          {trip.stops.map((stop) => (
            <li key={stop.id}>
              <StopRow
                name={`${stop.time ? `${stop.time} ` : ''}${stop.name}`}
                state={stop.state === 'ahead' ? null : t(`bus.stopState.${stop.state}`)}
                strong={stop.state === 'next'}
              >
                {unsent.includes(stop) ? null : list(stop)}
              </StopRow>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-2">
        {everyone.length > 0 ? <p className="text-lg text-text">{t('driver.onBus', { count: trip.on_bus })}</p> : null}
        {!morning && trip.on_bus > 0 ? (
          <p className="rounded-md bg-warning-muted px-4 py-3 text-warning">
            {t('driver.end.stillOn', {
              names: everyone.filter((c) => c.state === 'on').map((c) => c.name).join(', '),
            })}
          </p>
        ) : (
          <Button className={BIG} variant="ghost" disabled={busy} onClick={end}>
            {t(morning && trip.on_bus > 0 ? 'driver.end.arrive' : 'driver.end')}
          </Button>
        )}
      </section>
    </>
  );
}

/** A stop that opens to show its children. The list is only built while open, so it starts from the latest marks. */
function StopRow({
  name,
  state,
  strong,
  children,
}: {
  name: string;
  state: string | null;
  strong: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className={strong ? 'font-semibold text-text' : 'text-text-muted'}>{name}</span>
        <span className="flex items-center gap-2 text-sm text-text-muted">
          {state}
          <ChevronDown className={`size-5 ${open ? 'rotate-180' : ''}`} aria-hidden />
        </span>
      </button>
      {open ? <div className="px-4 pb-4">{children}</div> : null}
    </>
  );
}
