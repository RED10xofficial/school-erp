import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { driverApi, type DriverBus } from '../lib/bus-trip-api';
import { applyTap, savedDriver, saveDriver, type DriverAction, type Tap } from '../lib/driver-queue';
import type { ApiResult } from '../lib/request';

const RETRY_MS = 10_000;
/** `kept`: on the phone, to be sent when the internet is back. */
export type Sent = 'sent' | 'kept' | 'failed';

/** No answer, or one that says "later": the same tap may well arrive next time. */
const tryAgain = (res: ApiResult<unknown>) => !res.ok && (res.status === 0 || res.status === 429 || res.status >= 500);

/** F44, F60 — the driver's bus: loads it, sends what the driver does, and keeps it while offline. */
export function useDriverBus(key: string) {
  const api = useMemo(() => driverApi(key), [key]);
  const start = useMemo(() => savedDriver(key), [key]);
  const [bus, showBus] = useState<DriverBus | null>(start.bus);
  const [waiting, setWaiting] = useState(start.queue.length);
  const [badLink, setBadLink] = useState(false);
  const [error, setError] = useState(false);
  /** Taps the school's side did not take: the driver has to tell the office. */
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const busRef = useRef(start.bus);
  const queue = useRef<Tap[]>(start.queue);
  const sending = useRef(false);

  const keep = useCallback(
    (next: DriverBus | null) => {
      busRef.current = next;
      showBus(next);
      setWaiting(queue.current.length);
      saveDriver(key, { bus: next, queue: queue.current });
    },
    [key]
  );

  /** An answer from before the waiting taps arrive would take them off the screen again. */
  const take = useCallback(
    (res: ApiResult<DriverBus>): boolean => {
      if (res.ok) {
        setBadLink(false);
        if (queue.current.length === 0) keep(res.body);
      } else if (res.status === 401) {
        queue.current = [];
        keep(null);
        setBadLink(true);
      }
      return res.ok;
    },
    [keep]
  );

  const load = useCallback(async () => {
    const res = await api.get();
    // Without internet the saved trip is on the screen, which is no error.
    take(res);
    setError(!res.ok && !(res.status === 0 && busRef.current));
  }, [api, take]);

  const flush = useCallback(async () => {
    if (sending.current || queue.current.length === 0) return;
    sending.current = true;
    try {
      while (queue.current.length > 0) {
        const tap = queue.current[0]!;
        const res = await api.tap(tap);
        if (tryAgain(res)) return;
        if (!res.ok && res.status === 401) return void take(res);
        queue.current = queue.current.slice(1);
        // The trip had already ended: that is what this tap wanted.
        const ended = tap.path === 'end' && !res.ok && res.body.error?.code === 'NO_TRIP';
        if (!res.ok && !ended) setLost(true);
        if (res.ok) take(res);
        else keep(busRef.current);
        if (queue.current.length === 0 && !res.ok) await load();
      }
    } finally {
      sending.current = false;
    }
  }, [api, keep, load, take]);

  useEffect(() => {
    void flush().then(load);
    const again = () => {
      if (document.visibilityState === 'visible') void flush().then(load);
    };
    const timer = setInterval(() => void flush(), RETRY_MS);
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', again);
    };
  }, [flush, load]);

  /** Something that has to reach the school at once, or not at all. */
  const run = async (action: Promise<ApiResult<DriverBus>>): Promise<boolean> => {
    setBusy(true);
    const res = await action;
    setError(!take(res));
    // The office ended the trip, or it ran out of time.
    if (!res.ok && res.status === 409) void load();
    setBusy(false);
    return res.ok;
  };

  /** Something that may wait on the phone. */
  const act = async (action: DriverAction): Promise<Sent> => {
    const trip = busRef.current?.trip;
    if (!trip) return 'failed';
    const tap: Tap = { ...action, at: Date.now(), trip: trip.started_at };
    if (queue.current.length === 0) {
      setBusy(true);
      const res = await api.tap(tap);
      setBusy(false);
      if (!tryAgain(res)) {
        setError(!take(res));
        if (!res.ok && res.status === 409) void load();
        return res.ok ? 'sent' : 'failed';
      }
    }
    queue.current = [...queue.current, tap];
    setError(false);
    if (busRef.current) keep(applyTap(busRef.current, action));
    return 'kept';
  };

  return { api, bus, badLink, error, busy, waiting, lost, clearLost: () => setLost(false), load, take, run, act };
}
