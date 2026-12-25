import { useEffect, useRef, useState } from 'react';

import type { StopLocation } from '../lib/bus-api';

const SEND_EVERY_MS = 15_000;
/** An older fix would show the bus where it no longer is. */
const FRESH_MS = 60_000;

export type ShareState = 'waiting' | 'sharing' | 'blocked' | 'no_signal' | 'offline';

/**
 * F44 — while `active`, sends the phone's place every 15 seconds and keeps the screen on: a phone
 * browser stops giving the location once the screen is off or another app is in front.
 */
export function useShareLocation(
  active: boolean,
  send: (position: StopLocation & { accuracy: number }) => Promise<boolean>,
): { state: ShareState; sentAt: Date | null; place: () => StopLocation | null } {
  const [state, setState] = useState<ShareState>('waiting');
  const [sentAt, setSentAt] = useState<Date | null>(null);
  const sendRef = useRef(send);
  const placeRef = useRef<StopLocation | null>(null);
  useEffect(() => {
    sendRef.current = send;
  });

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let latest: GeolocationPosition | null = null;
    let lastTry = 0;
    let busy = false;
    let lock: WakeLockSentinel | null = null;

    async function push() {
      if (busy || stopped || Date.now() - lastTry < SEND_EVERY_MS - 1000) return;
      if (!latest || Date.now() - latest.timestamp > FRESH_MS) return;
      busy = true;
      lastTry = Date.now();
      const { latitude, longitude, accuracy } = latest.coords;
      const ok = await sendRef.current({ lat: latitude, lng: longitude, accuracy });
      busy = false;
      if (stopped) return;
      setState(ok ? 'sharing' : 'offline');
      if (ok) setSentAt(new Date());
    }

    const watch = navigator.geolocation?.watchPosition(
      (position) => {
        latest = position;
        placeRef.current = { lat: position.coords.latitude, lng: position.coords.longitude };
        void push();
      },
      (error) => {
        if (!stopped) setState(error.code === error.PERMISSION_DENIED ? 'blocked' : 'no_signal');
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
    const timer = setInterval(() => void push(), SEND_EVERY_MS);

    async function keepAwake() {
      if (document.visibilityState !== 'visible') return;
      const got = await navigator.wakeLock?.request('screen').catch(() => null);
      if (stopped) void got?.release();
      else lock = got ?? null;
    }
    void keepAwake();
    document.addEventListener('visibilitychange', keepAwake);

    return () => {
      stopped = true;
      placeRef.current = null;
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', keepAwake);
      void lock?.release();
    };
  }, [active]);

  return { state, sentAt, place: () => placeRef.current };
}
