import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import type { LiveTrip } from '../../api/bus';
import { fit, moveCenter, tilesFor, toScreen, toWorld } from '../../lib/map-tiles';
import { busHeadline, minutesSince, rideLine } from './live-bus';

const kochi = { lat: 9.9312, lng: 76.2673 };
const size = { width: 340, height: 300 };

describe('F44 — map', () => {
  it('asks OpenStreetMap for the pictures around a place', () => {
    const tiles = tilesFor('https://t/{z}/{x}/{y}.png', toWorld(kochi), 13, size);
    // Known tile of Kochi at zoom 13.
    expect(tiles.map((t) => t.url)).toContain('https://t/13/5831/3869.png');
    // They cover the whole view.
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.left)) + 256).toBeGreaterThanOrEqual(size.width);
    expect(Math.max(...tiles.map((t) => t.top)) + 256).toBeGreaterThanOrEqual(size.height);
  });

  it('shows both the bus and the stop, and moves with the finger', () => {
    const points = [toWorld(kochi), toWorld({ lat: 9.98, lng: 76.3 })];
    const view = fit(points, size);
    for (const p of points) {
      const at = toScreen(p, view.center, view.zoom, size);
      expect(at.left).toBeGreaterThan(0);
      expect(at.left).toBeLessThan(size.width);
      expect(at.top).toBeGreaterThan(0);
      expect(at.top).toBeLessThan(size.height);
    }
    const before = toScreen(points[0]!, view.center, view.zoom, size);
    const after = toScreen(points[0]!, moveCenter(view.center, 30, -20, view.zoom), view.zoom, size);
    expect(after.left - before.left).toBeCloseTo(30);
    expect(after.top - before.top).toBeCloseTo(-20);
  });
});

describe('F44 — what the parent reads', () => {
  const trip = (stops_away: number | null, state: LiveTrip['stops'][number]['state']): LiveTrip => ({
    direction: 'morning',
    running: true,
    started_at: '2026-12-28T02:00:00Z',
    ended_at: null,
    position: null,
    delay_minutes: 0,
    stops: [{ id: 'a', name: 'Church', time: null, location: null, state }],
    child: { stop_id: 'a', stops_away, expected: null },
  });

  it('says how far the bus is, in both languages', () => {
    expect(busHeadline(trip(3, 'ahead'))).toEqual({ key: 'parent.bus.live.away', count: 3 });
    expect(busHeadline(trip(1, 'next')).key).toBe('parent.bus.live.yourNext');
    expect(busHeadline(trip(null, 'reached')).key).toBe('parent.bus.live.passed');
    expect(busHeadline(trip(null, 'skipped')).key).toBe('parent.bus.live.skipped');
    expect(minutesSince('2026-12-28T02:00:00Z', Date.parse('2026-12-28T02:04:30Z'))).toBe(4);
    const source = ['LiveBus.tsx', 'BusMap.tsx'].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url).href), 'utf8')).join();
    const keys = [...source.matchAll(/'(parent\.bus\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    keys.push('yourNext', 'away_one', 'away_other', 'passed', 'skipped', 'onRoad');
    for (const key of keys.map((k) => (k.includes('.') ? k : `parent.bus.live.${k}`))) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });

  it('F51 — a child who is not on the bus does not wait for a stop', () => {
    const ride = { state: 'on' as const, on_at: '2026-12-28T10:00:00.000Z', off_at: null, missed_at: null };
    const trip = {
      direction: 'afternoon', running: true, started_at: '', ended_at: null, position: null, delay_minutes: 0, stops: [],
      child: { stop_id: 's', stops_away: 2, expected: null },
    } as LiveTrip;
    expect(busHeadline(trip, ride)).toEqual({ key: 'parent.bus.live.away', count: 2 });
    expect(busHeadline(trip, { ...ride, state: 'missed' }).key).toBe('parent.bus.live.onRoad');
    expect(rideLine('afternoon', ride)).toEqual({ key: 'parent.bus.ride.afternoon.on', time: '15:30' });
  });
});
