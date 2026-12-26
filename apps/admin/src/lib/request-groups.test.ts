import { describe, expect, it } from 'vitest';

import type { AdminBusRequest, BusRoute } from './bus-api';
import { groupRequests } from './request-groups';

const request = (id: string, lat?: number, status = 'open') =>
  ({ id, status, ...(lat ? { place: { lat, lng: 76.2 } } : {}) }) as AdminBusRequest;
const route = {
  name: 'Route 1',
  active: true,
  stops: [{ name: 'Church', location: { lat: 10.05, lng: 76.2 } }, { name: 'No place' }],
} as BusRoute;

describe('F60 requests on the map', () => {
  it('puts families near each other together, the largest group first', () => {
    // 0.001 degrees are about 111 metres.
    const rows = [
      request('far', 10.02),
      request('a', 10.0),
      request('b', 10.003),
      request('c', 10.005),
      request('typed only'),
      request('done', 10.0, 'approved'),
    ];
    const groups = groupRequests(rows, [route]);
    expect(groups.map((g) => g.requests.map((r) => r.id))).toEqual([['a', 'b', 'c'], ['far']]);
    expect(groups[1]!.nearest).toEqual({ name: 'Church', route: 'Route 1', metres: 3336 });
  });
});
