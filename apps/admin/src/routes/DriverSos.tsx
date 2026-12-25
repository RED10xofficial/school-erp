import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Phone, Siren } from 'lucide-react';

import { Button } from '../components/Button';
import type { StopLocation } from '../lib/bus-api';
import type { DriverBus } from '../lib/bus-trip-api';

const BIG = 'h-auto min-h-14 w-full gap-2 whitespace-normal py-3 text-lg';
const RETRY_MS = 5_000;
/** An answered call is news for this long. */
const SHOW_HANDLED_MS = 2 * 60 * 60_000;

type Props = {
  bus: DriverBus;
  /** Where the phone is, when it already shares its location. */
  place: () => StopLocation | null;
  onSos: (position: StopLocation | null) => Promise<boolean>;
  onCancel: () => Promise<boolean>;
};

const clock = (iso: string) => new Date(iso).toTimeString().slice(0, 5);

/** F51 — one tap asks the office for help; it is tried again until the office has it. */
export function DriverSos({ bus, place, onSos, onCancel }: Props) {
  const { t } = useTranslation();
  const [sending, setSending] = useState(false);
  const wanted = useRef(false);
  const send = useRef(onSos);
  useEffect(() => {
    send.current = onSos;
  });

  useEffect(() => {
    if (!sending) return;
    let stopped = false;
    const attempt = async () => {
      if (stopped) return;
      const ok = await send.current(place());
      if (ok && !stopped) setSending(false);
    };
    void attempt();
    const timer = setInterval(() => void attempt(), RETRY_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // `place` reads the latest place when called.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sending]);

  function start() {
    wanted.current = true;
    setSending(true);
    if (place()) return;
    // The call for help does not wait for the place; it follows when the phone finds it.
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => {
        if (wanted.current) void send.current({ lat: coords.latitude, lng: coords.longitude });
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 30_000 },
    );
  }

  async function cancel() {
    if (!window.confirm(t('driver.sos.cancelConfirm'))) return;
    wanted.current = false;
    setSending(false);
    await onCancel();
  }

  const { sos, office_phone } = bus;
  const open = Boolean(sos && !sos.handled_at && !sos.cancelled_at);
  const handled = sos?.handled_at && Date.now() - Date.parse(sos.handled_at) < SHOW_HANDLED_MS ? sos.handled_at : null;
  const calls = (
    <div className="grid gap-2 sm:grid-cols-2">
      {office_phone ? <Call number={office_phone} label={t('driver.sos.callOffice')} /> : null}
      <Call number="112" label={t('driver.sos.call112')} />
    </div>
  );

  if (sending || open) {
    return (
      <section role="alert" className="space-y-3 rounded-lg bg-error-muted p-4 text-error">
        <p className="text-xl font-semibold">
          {sending ? t('driver.sos.sending') : t('driver.sos.sent', { time: clock(sos!.at) })}
        </p>
        <p>{t(sending ? 'driver.sos.sendingHint' : 'driver.sos.sentHint')}</p>
        {calls}
        <Button className={BIG} variant="ghost" onClick={() => void cancel()}>
          {t('driver.sos.cancel')}
        </Button>
      </section>
    );
  }
  return (
    <section className="space-y-2">
      {handled ? (
        <p role="status" className="rounded-md bg-success-muted px-4 py-3 text-success">
          {t('driver.sos.handled', { time: clock(handled) })}
        </p>
      ) : null}
      <Button className={BIG} variant="destructive" onClick={start}>
        <Siren className="size-6" aria-hidden />
        {t('driver.sos.button')}
      </Button>
      {office_phone ? <Call number={office_phone} label={t('driver.sos.callOffice')} /> : null}
    </section>
  );
}

function Call({ number, label }: { number: string; label: string }) {
  return (
    <a
      href={`tel:${number.replace(/[ -]/g, '')}`}
      className="flex min-h-14 items-center justify-center gap-2 rounded-md border border-border bg-surface-elevated px-4 py-3 text-lg font-medium text-text"
    >
      <Phone className="size-5" aria-hidden />
      {label}
    </a>
  );
}
