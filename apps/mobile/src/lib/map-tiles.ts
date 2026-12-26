/** F44 — where things go on a map of 256-point pictures ("tiles"), as OpenStreetMap serves them. */
export type LatLng = { lat: number; lng: number };
/** A place as a share of the whole world map: 0 to 1 from the west and from the north. */
export type WorldPoint = { x: number; y: number };
export type Size = { width: number; height: number };

export const TILE = 256;
export const MIN_ZOOM = 5;
export const MAX_ZOOM = 18;

export function toWorld({ lat, lng }: LatLng): WorldPoint {
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: lng / 360 + 0.5, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) };
}

/** The other way round: which place lies at a point of the world map. */
export function toPlace({ x, y }: WorldPoint): LatLng {
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
  return { lat, lng: (x - 0.5) * 360 };
}

const worldSize = (zoom: number) => TILE * 2 ** zoom;

/** Where a place is on the screen, with `center` in the middle. */
export function toScreen(point: WorldPoint, center: WorldPoint, zoom: number, size: Size) {
  const scale = worldSize(zoom);
  return { left: (point.x - center.x) * scale + size.width / 2, top: (point.y - center.y) * scale + size.height / 2 };
}

/** The new middle after a finger moved the map by this much. */
export function moveCenter(center: WorldPoint, dx: number, dy: number, zoom: number): WorldPoint {
  const scale = worldSize(zoom);
  return { x: center.x - dx / scale, y: Math.min(1, Math.max(0, center.y - dy / scale)) };
}

/** The closest view that still shows every place, with room around them. */
export function fit(points: WorldPoint[], size: Size, margin = 44): { center: WorldPoint; zoom: number } {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let zoom = 16;
  while (
    zoom > MIN_ZOOM &&
    ((right - left) * worldSize(zoom) > size.width - 2 * margin ||
      (bottom - top) * worldSize(zoom) > size.height - 2 * margin)
  ) {
    zoom -= 1;
  }
  return { center: { x: (left + right) / 2, y: (top + bottom) / 2 }, zoom };
}

export type Tile = { key: string; url: string; left: number; top: number };

/** The pictures that cover the view. */
export function tilesFor(template: string, center: WorldPoint, zoom: number, size: Size): Tile[] {
  const count = 2 ** zoom;
  const left = center.x * worldSize(zoom) - size.width / 2;
  const top = center.y * worldSize(zoom) - size.height / 2;
  const tiles: Tile[] = [];
  for (let y = Math.floor(top / TILE); y * TILE < top + size.height; y += 1) {
    if (y < 0 || y >= count) continue;
    for (let x = Math.floor(left / TILE); x * TILE < left + size.width; x += 1) {
      const column = ((x % count) + count) % count;
      tiles.push({
        key: `${zoom}/${x}/${y}`,
        url: template.replace('{z}', String(zoom)).replace('{x}', String(column)).replace('{y}', String(y)),
        left: x * TILE - left,
        top: y * TILE - top,
      });
    }
  }
  return tiles;
}
