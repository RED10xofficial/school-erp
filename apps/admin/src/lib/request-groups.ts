import type { AdminBusRequest, BusRoute, StopLocation } from './bus-api';

/** Families this close together could share one stop. */
const TOGETHER_M = 600;

export type RequestGroup = {
  id: string;
  place: StopLocation;
  requests: AdminBusRequest[];
  /** The stop that is there already, if any. */
  nearest: { name: string; route: string; metres: number } | null;
};

export function metresBetween(a: StopLocation, b: StopLocation): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6_371_000;
}

const middle = (places: StopLocation[]): StopLocation => ({
  lat: places.reduce((sum, p) => sum + p.lat, 0) / places.length,
  lng: places.reduce((sum, p) => sum + p.lng, 0) / places.length,
});

/** F60 — open requests that lie close together, the largest group first. */
export function groupRequests(requests: AdminBusRequest[], routes: BusRoute[]): RequestGroup[] {
  const groups: { place: StopLocation; requests: AdminBusRequest[] }[] = [];
  for (const request of requests) {
    if (request.status !== 'open' || !request.place) continue;
    const near = groups
      .map((group) => ({ group, metres: metresBetween(group.place, request.place!) }))
      .filter((g) => g.metres <= TOGETHER_M)
      .sort((a, b) => a.metres - b.metres)[0]?.group;
    if (near) {
      near.requests.push(request);
      near.place = middle(near.requests.map((r) => r.place!));
    } else groups.push({ place: request.place, requests: [request] });
  }
  const stops = routes
    .filter((r) => r.active)
    .flatMap((r) => r.stops.flatMap((s) => (s.location ? [{ name: s.name, route: r.name, place: s.location }] : [])));
  return groups
    .map(({ place, requests: rows }) => {
      const nearest = stops
        .map((s) => ({ name: s.name, route: s.route, metres: Math.round(metresBetween(s.place, place)) }))
        .sort((a, b) => a.metres - b.metres)[0];
      return { id: rows[0]!.id, place, requests: rows, nearest: nearest ?? null };
    })
    .sort((a, b) => b.requests.length - a.requests.length);
}
