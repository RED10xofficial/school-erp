import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { BusMap, type MapMarker } from '../components/BusMap';
import { Button } from '../components/Button';
import { FieldSelect } from '../components/FieldSelect';
import { PageEmpty, PageSurface } from '../components/PageLayout';
import { classLabel, type AdminBusRequest, type BusRoute, type StopLocation } from '../lib/bus-api';
import type { MapConfig } from '../lib/bus-trip-api';
import { groupRequests } from '../lib/request-groups';

type Props = {
  config: MapConfig;
  requests: AdminBusRequest[];
  routes: BusRoute[];
  onAddStop: (route: BusRoute, place: StopLocation) => void;
};

/**
 * F60 — where families ask for the bus. Only numbers on the map; names after a click, so that a
 * screen in the office does not show who lives where.
 */
export function BusRequestMap({ config, requests, routes, onAddStop }: Props) {
  const { t } = useTranslation();
  const groups = useMemo(() => groupRequests(requests, routes), [requests, routes]);
  const usable = routes.filter((r) => r.active);
  const [routeId, setRouteId] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const markers = useMemo(
    (): MapMarker[] => [
      ...routes.flatMap((r) =>
        r.active
          ? r.stops.flatMap((s): MapMarker[] =>
              s.location ? [{ id: s.id, place: s.location, label: `${s.name} (${r.name})`, kind: 'faded' }] : []
            )
          : []
      ),
      ...groups.map((g): MapMarker => ({
        id: g.id,
        place: g.place,
        label: String(g.requests.length),
        kind: 'bus',
        named: true,
      })),
    ],
    [groups, routes]
  );
  const typedOnly = requests.filter(
    (r) => r.status === 'open' && !r.place && (r.type === 'join' || r.type === 'new_stop')
  ).length;

  if (groups.length === 0) return <PageEmpty message={t('admin.bus.map.empty')} />;
  return (
    <>
      <p className="text-sm text-text-muted">{t('admin.bus.map.how')}</p>
      <BusMap config={config} markers={markers} label={t('admin.bus.map.label')} />
      {typedOnly > 0 ? (
        <p className="text-sm text-text-muted">{t('admin.bus.map.typedOnly', { count: typedOnly })}</p>
      ) : null}
      <FieldSelect
        label={t('admin.bus.map.route')}
        value={routeId}
        onChange={setRouteId}
        placeholder={t('roster.select')}
        required={false}
        className="sm:w-72"
        options={usable.map((r) => ({ value: r.id, label: r.name }))}
      />
      {groups.map((group) => (
        <PageSurface key={group.id} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-text">{t('admin.bus.map.group', { count: group.requests.length })}</h2>
              {group.nearest ? (
                <p className="text-sm text-text-muted">
                  {t('admin.bus.map.nearest', {
                    stop: group.nearest.name,
                    route: group.nearest.route,
                    // The places are only good to about 100 metres.
                    metres: Math.max(100, Math.round(group.nearest.metres / 100) * 100),
                  })}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={open === group.id}
                onClick={() => setOpen(open === group.id ? null : group.id)}
              >
                {t('admin.bus.map.show')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!routeId}
                onClick={() =>
                  onAddStop(
                    usable.find((r) => r.id === routeId)!,
                    group.place
                  )
                }
              >
                <Plus className="size-4" aria-hidden />
                {t('admin.bus.map.addStop')}
              </Button>
            </div>
          </div>
          {open === group.id ? (
            <ul className="space-y-1 text-sm text-text">
              {group.requests.map((r) => (
                <li key={r.id}>
                  {r.student.name} · {classLabel(r.student)}
                  {r.place_text ? <span className="text-text-muted"> · {r.place_text}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </PageSurface>
      ))}
    </>
  );
}
