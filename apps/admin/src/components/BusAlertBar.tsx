import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Siren, TriangleAlert } from 'lucide-react';

import { busLiveApi, type HandledAlert, type OfficeAlerts } from '../lib/bus-trip-api';
import { Button } from './Button';

const REFRESH_MS = 20_000;
const NONE: OfficeAlerts = { sos: [], missed: [], fleet: { papers: 0, papers_expired: 0, leaves: 0 } };
/** The day on which somebody at this computer hid the reminder about papers. */
const HIDDEN = 'classsync.bus-papers-hidden';
const today = () => new Date().toDateString();

// Every page has a shell of its own: what was already shown must not vanish or sound again.
let latest = NONE;
const heard = new Set<string>();

const clock = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
const mapLink = ({ lat, lng }: { lat: number; lng: number }) =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;

/** Browsers only allow sound after a first click on the page; then the bar alone has to do. */
function beep() {
  try {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    tone.frequency.value = 880;
    tone.connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.8);
    tone.onended = () => void audio.close();
  } catch {
    /* no sound on this computer */
  }
}

/** F51 — on every office page: a driver's call for help, and children who did not get on the bus. */
export function BusAlertBar() {
  const { t } = useTranslation();
  const [alerts, setAlerts] = useState(latest);
  const [failed, setFailed] = useState(false);
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN) === today());

  const load = useCallback(async () => {
    const res = await busLiveApi.alerts();
    if (!res.ok) return;
    const fresh = res.body.sos.map((s) => s.route_id + s.at).filter((id) => !heard.has(id));
    fresh.forEach((id) => heard.add(id));
    if (fresh.length > 0) beep();
    latest = res.body;
    setAlerts(latest);
  }, []);

  useEffect(() => {
    void load();
    // Also when the tab is in the background: a call for help must still be heard.
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function settle(alert: HandledAlert) {
    const res = await busLiveApi.handled(alert);
    setFailed(!res.ok);
    if (res.ok) {
      latest = {
        ...latest,
        sos: latest.sos.filter((s) => alert.kind !== 'sos' || s.route_id !== alert.route_id),
        missed: latest.missed.filter(
          (m) => alert.kind !== 'missed' || m.student_id !== alert.student_id || m.direction !== alert.direction
        ),
      };
      setAlerts(latest);
    } else void load();
  }

  const { papers, papers_expired, leaves } = alerts.fleet;
  const reminder =
    !hidden && papers + leaves > 0 ? (
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-warning-muted px-4 py-2 text-sm text-warning sm:px-6">
        <p className="min-w-0 flex-1">
          {[
            papers > 0 ? t('admin.busAlert.papers', { count: papers }) : null,
            papers_expired > 0 ? t('admin.busAlert.papersOver', { count: papers_expired }) : null,
            leaves > 0 ? t('admin.busAlert.leaves', { count: leaves }) : null,
          ]
            .filter(Boolean)
            .join(' ')}{' '}
          <Link className="font-semibold underline" to="/admin/bus?tab=fleet">
            {t('admin.busAlert.open')}
          </Link>
        </p>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            localStorage.setItem(HIDDEN, today());
            setHidden(true);
          }}
        >
          {t('admin.busAlert.hide')}
        </Button>
      </div>
    ) : null;

  if (alerts.sos.length + alerts.missed.length === 0) return reminder;
  return (
    <>
      <div className="max-h-72 shrink-0 overflow-y-auto border-b border-border" role="alert">
        {alerts.sos.map((s) => (
          <div key={s.route_id} className="flex flex-wrap items-center gap-3 bg-error px-4 py-3 text-primary-foreground sm:px-6">
            <Siren className="size-6 shrink-0" aria-hidden />
            <p className="min-w-0 flex-1 font-semibold">
              {t('admin.busAlert.sos', { route: s.route_name, time: clock(s.at) })}
              <span className="block text-sm font-normal">
                {s.cancelled_at
                  ? t('admin.busAlert.sosCancelled', { time: clock(s.cancelled_at) })
                  : t(s.position ? 'admin.busAlert.sosHint' : 'admin.busAlert.sosNoPlace')}
              </span>
            </p>
            <span className="flex flex-wrap items-center gap-3 text-sm">
              {s.position ? (
                <a className="underline" href={mapLink(s.position)} target="_blank" rel="noreferrer">
                  {t('admin.busAlert.map')}
                </a>
              ) : null}
              <Link className="underline" to="/admin/emergency">
                {t('admin.busAlert.tellFamilies')}
              </Link>
              <Button size="sm" variant="secondary" onClick={() => void settle({ kind: 'sos', route_id: s.route_id, at: s.at })}>
                {t('admin.busAlert.sosHandled')}
              </Button>
            </span>
          </div>
        ))}
        {alerts.missed.map((m) => (
          <div
            key={`${m.student_id}${m.direction}`}
            className="flex flex-wrap items-center gap-3 border-t border-border bg-warning-muted px-4 py-2 text-sm text-warning sm:px-6"
          >
            <TriangleAlert className="size-5 shrink-0" aria-hidden />
            <p className="min-w-0 flex-1">
              <Link className="font-semibold underline" to={`/admin/students/${m.student_id}`}>
                {m.student.name}
              </Link>{' '}
              {m.student.class_name} {m.student.division_name}:{' '}
              {t(`admin.busAlert.missed.${m.direction}`, { route: m.route_name, stop: m.stop_name, time: clock(m.at) })}
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                void settle({ kind: 'missed', route_id: m.route_id, date: m.date, direction: m.direction, student_id: m.student_id })
              }
            >
              {t('admin.busAlert.missedHandled')}
            </Button>
          </div>
        ))}
        {failed ? <p className="bg-error-muted px-6 py-2 text-sm text-error">{t('admin.bus.error.save')}</p> : null}
      </div>
      {reminder}
    </>
  );
}
