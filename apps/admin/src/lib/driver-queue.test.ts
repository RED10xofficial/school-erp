import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DriverBus, DriverChild, DriverStop, TripDirection } from './bus-trip-api';
import { applyTap, savedDriver, saveDriver } from './driver-queue';

const child = (id: string, state: DriverChild['state'] = null, expected = true): DriverChild => ({
  id,
  name: id,
  class_label: '4 A',
  expected,
  state,
});
const stop = (id: string, state: DriverStop['state'], children: DriverChild[]): DriverStop => ({
  id,
  name: id,
  time: null,
  location: null,
  state,
  listed: false,
  children,
});
const bus = (direction: TripDirection, stops: DriverStop[]): DriverBus => ({
  route: { id: 'r', name: 'Route 1', service_status: 'normal', status_note: null, status_minutes: null },
  stop_count: stops.length,
  office_phone: null,
  sos: null,
  access: 'drive',
  relief: false,
  relief_days: null,
  leaves: [],
  trip: {
    direction,
    running: true,
    started_at: '2026-12-28T02:00:00.000Z',
    ended_at: null,
    position: null,
    delay_minutes: 0,
    stops,
    on_bus: 0,
    school_listed: false,
  },
});
const states = (b: DriverBus) => b.trip!.stops.map((s) => s.state);
const children = (b: DriverBus) => b.trip!.stops.flatMap((s) => s.children.map((c) => c.state));

describe('F60 taps without internet', () => {
  it('moves on to the next stop that is not left out', () => {
    const start = bus('morning', [
      stop('a', 'next', []),
      stop('b', 'ahead', []),
      stop('c', 'skipped', []),
      stop('d', 'ahead', []),
    ]);
    expect(states(applyTap(start, { path: 'reached', body: { stop_id: 'b' } }))).toEqual([
      'reached',
      'reached',
      'skipped',
      'next',
    ]);
  });

  it('marks who got on, and who did not only at a stop the bus has been to', () => {
    const all = [child('x'), child('y'), child('z', null, false)];
    const list = { path: 'list' as const, body: { place: 'a', ticked: ['x'] } };
    const been = applyTap(bus('morning', [stop('a', 'reached', all)]), list);
    expect(children(been)).toEqual(['on', 'missed', null]);
    expect(been.trip).toMatchObject({ on_bus: 1, stops: [{ listed: true }] });
    expect(children(applyTap(bus('morning', [stop('a', 'next', all)]), list))).toEqual(['on', null, null]);
  });

  it('going home, children get on at school and off at their stop', () => {
    const start = bus('afternoon', [stop('a', 'reached', [child('x'), child('y')])]);
    const school = applyTap(start, { path: 'list', body: { place: 'school', ticked: ['x'] } });
    expect(children(school)).toEqual(['on', 'missed']);
    expect(school.trip).toMatchObject({ on_bus: 1, school_listed: true, stops: [{ listed: false }] });
    expect(applyTap(school, { path: 'list', body: { place: 'a', ticked: ['x'] } }).trip!.on_bus).toBe(0);
  });

  it('shows a report, and takes left-out stops back with "all well"', () => {
    const start = bus('morning', [stop('a', 'reached', []), stop('b', 'next', []), stop('c', 'ahead', [])]);
    const changed = applyTap(start, { path: 'report', body: { kind: 'route_changed', skipped: ['a', 'b'] } });
    expect(states(changed)).toEqual(['reached', 'skipped', 'next']);
    const late = applyTap(changed, { path: 'report', body: { kind: 'late', minutes: 20 } });
    expect(late.route).toMatchObject({ service_status: 'delayed', status_minutes: 20 });
    expect(states(late)).toEqual(['reached', 'skipped', 'next']);
    expect(states(applyTap(late, { path: 'report', body: { kind: 'normal' } }))).toEqual(['reached', 'next', 'ahead']);
  });

  describe('on the phone', () => {
    let store: Record<string, string>;
    beforeEach(() => {
      vi.useRealTimers();
      // Like the real one: what is kept are its own properties.
      store = Object.create({
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => void (store[k] = v),
        removeItem: (k: string) => void delete store[k],
      }) as Record<string, string>;
      vi.stubGlobal('localStorage', store);
    });
    const running = bus('morning', [stop('a', 'next', [child('Asha')])]);

    it('is only for the same link, and never holds the key', () => {
      saveDriver('abcdef0123456789', { bus: running, queue: [] });
      expect(JSON.stringify(store)).not.toContain('abcdef0123456789');
      expect(savedDriver('abcdef0123456789').bus).toEqual(running);
      expect(savedDriver('ffffffff23456789').bus).toBeNull();
      // A relief driver opens the other link: what waits for the first one stays.
      saveDriver('ffffffff23456789', { bus: null, queue: [] });
      expect(savedDriver('abcdef0123456789').bus).toEqual(running);
    });

    it('forgets a trip nobody ended, whichever link is opened', () => {
      vi.useFakeTimers();
      saveDriver('abcdef0123456789', { bus: running, queue: [] });
      vi.advanceTimersByTime(13 * 60 * 60_000);
      savedDriver('ffffffff23456789');
      expect(Object.keys(store)).toEqual([]);
    });

    it('holds no names once the trip has ended and everything is sent', () => {
      saveDriver('abcdef0123456789', { bus: running, queue: [] });
      const ended = applyTap(running, { path: 'end', body: { all_off: false } });
      saveDriver('abcdef0123456789', {
        bus: ended,
        queue: [{ path: 'end', body: { all_off: false }, at: 1, trip: 't' }],
      });
      expect(JSON.stringify(store)).not.toContain('Asha');
      saveDriver('abcdef0123456789', { bus: ended, queue: [] });
      expect(Object.keys(store)).toEqual([]);
    });
  });
});
