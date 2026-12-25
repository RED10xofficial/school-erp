import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import type { StopLocation } from '../lib/bus-api';
import type { MapConfig } from '../lib/bus-trip-api';

export type MapMarker = {
  id: string;
  place: StopLocation;
  label: string;
  kind: 'bus' | 'stop' | 'faded';
  /** Show the label all the time, not only on hover. */
  named?: boolean;
};

/** Kerala, when there is nothing to show yet. */
const START: L.LatLngTuple = [10.3, 76.4];

const LOOK: Record<MapMarker['kind'], [size: number, className: string]> = {
  bus: [26, 'rounded-full border-4 border-white bg-primary shadow-lg'],
  stop: [16, 'rounded-full border-2 border-white bg-secondary shadow'],
  faded: [12, 'rounded-full border-2 border-white bg-muted-foreground shadow'],
};

/** F44 — OpenStreetMap through Leaflet. With `onPick`, a click chooses a place. */
export function BusMap({
  config,
  markers,
  label,
  onPick,
  className = 'h-[28rem]',
}: {
  config: MapConfig;
  markers: MapMarker[];
  label: string;
  onPick?: (place: StopLocation) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pick = useRef(onPick);
  const fitted = useRef('');
  useEffect(() => {
    pick.current = onPick;
  });

  useEffect(() => {
    const m = L.map(box.current!).setView(START, 8);
    L.tileLayer(config.tiles, { attribution: config.credit, maxZoom: 19 }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e) => pick.current?.({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.wrap().lng.toFixed(6) }));
    // The side panel slides in, so the box gets its size after the map is made.
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    map.current = m;
    fitted.current = '';
    return () => {
      resize.disconnect();
      m.remove();
    };
  }, [config.tiles, config.credit]);

  useEffect(() => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    for (const m of markers) {
      const [size, className] = LOOK[m.kind];
      const icon = L.divIcon({ className, iconSize: [size, size] });
      // Text, never HTML: names come from people.
      const text = document.createElement('span');
      text.textContent = m.label;
      L.marker([m.place.lat, m.place.lng], { icon, alt: m.label, zIndexOffset: m.kind === 'bus' ? 1000 : 0 })
        .bindTooltip(text, { permanent: m.named, direction: 'top', offset: [0, -size / 2] })
        .addTo(layer.current);
    }
    // Moves the view only when other things are shown, not each time a bus moves.
    const shown = markers.map((m) => m.id).join();
    if (markers.length > 0 && shown !== fitted.current && !(onPick && fitted.current)) {
      const bounds = L.latLngBounds(markers.map((m) => [m.place.lat, m.place.lng] as L.LatLngTuple));
      map.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      fitted.current = shown;
    }
  }, [markers, onPick]);

  return <div ref={box} role="region" aria-label={label} className={`isolate w-full rounded-lg border border-border ${className}`} />;
}
