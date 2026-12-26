import { describe, expect, it } from 'vitest';

import { moveCenter, toPlace, toWorld } from '../../lib/map-tiles';

describe('F60 — a place chosen on the map', () => {
  it('comes back as the place that lies under the pin', () => {
    const start = { lat: 9.98, lng: 76.28 };
    const same = toPlace(toWorld(start));
    expect(same.lat).toBeCloseTo(start.lat, 6);
    expect(same.lng).toBeCloseTo(start.lng, 6);
    // The map pulled down and to the right shows what lies further north and west.
    const moved = toPlace(moveCenter(toWorld(start), 100, 100, 13));
    expect(moved.lat).toBeGreaterThan(start.lat);
    expect(moved.lng).toBeLessThan(start.lng);
  });
});
