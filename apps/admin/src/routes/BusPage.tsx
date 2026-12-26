import { FormEvent, lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Ban, Check, Link as LinkIcon, MapPin, Pencil, Plus, Power, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { Input } from '../components/Input';
import {
  DataTable,
  PageEmpty,
  PageHeader,
  PageLayout,
  PageSurface,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { StudentSearchField } from '../components/StudentSearchField';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { TableSearch } from '../components/TableSearch';
import { Skeleton } from '@/components/ui/skeleton';
import { useValidatedForm } from '../hooks/useValidatedForm';
import type { MeUser } from '../lib/auth-api';
import {
  busApi,
  FEE_PERIODS,
  SERVICE_STATUSES,
  classLabel,
  requestStatusTone,
  serviceStatusTone,
  type AdminBusRequest,
  type BusRequest,
  type BusRosterRow,
  type BusRoute,
  type BusServiceStatus,
  type BusStop,
  type BusStudent,
  type StopLocation,
} from '../lib/bus-api';
import type { MapConfig } from '../lib/bus-trip-api';
import { showDate } from '../lib/bus-fleet-api';
import { toLocalIsoDate } from '../lib/utils';
import { apiErrorMessage, rosterApi, type ClassWithDivisions, type StudentAdmin } from '../lib/roster-api';
import { matchesTableSearch } from '../lib/table-search';
import { BusBoardingTab } from './BusBoardingTab';
import { BusDriverLinkPanel } from './BusDriverLinkPanel';
import { BusFleetTab } from './BusFleetTab';

// The map library is only loaded where a map is shown.
const BusLiveTab = lazy(() => import('./BusLiveTab').then((m) => ({ default: m.BusLiveTab })));
const BusRequestMap = lazy(() => import('./BusRequestMap').then((m) => ({ default: m.BusRequestMap })));
const BusMap = lazy(() => import('../components/BusMap').then((m) => ({ default: m.BusMap })));

type BusPageProps = { user: MeUser; onLogout: () => void };
const TABS = ['live', 'boarding', 'requests', 'roster', 'routes', 'fleet'] as const;
type Tab = (typeof TABS)[number];
type Panel =
  | { kind: 'decide'; request: AdminBusRequest; decision: 'approve' | 'reject' }
  | { kind: 'assign'; student: BusStudent | null; routeId?: string; stopId?: string }
  | { kind: 'end'; row: BusRosterRow }
  | { kind: 'route'; route: BusRoute | null }
  | { kind: 'status'; route: BusRoute }
  | { kind: 'stop'; route: BusRoute; stop: BusStop | null; place?: StopLocation }
  | { kind: 'driver'; route: BusRoute }
  | null;

/** F15 — bus routes, stops, who rides where, family requests, and (F44) the buses on the road. */
export function BusPage({ user, onLogout }: BusPageProps) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((name) => name === params.get('tab')) ?? 'live';
  const setTab = (name: Tab) => setParams({ tab: name }, { replace: true });
  const [routes, setRoutes] = useState<BusRoute[]>([]);
  const [map, setMap] = useState<MapConfig | null>(null);
  const [roster, setRoster] = useState<BusRosterRow[]>([]);
  const [requests, setRequests] = useState<AdminBusRequest[]>([]);
  const [showDecided, setShowDecided] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [r, ro, rq] = await Promise.all([
      busApi.routes(),
      busApi.roster(),
      busApi.requests(showDecided ? 'all' : 'open'),
    ]);
    setLoading(false);
    if (!r.ok || !ro.ok || !rq.ok) {
      setError(t('admin.bus.error.load'));
      return;
    }
    setRoutes(r.body.data);
    setMap(r.body.map);
    setRoster(ro.body.data);
    setRequests(rq.body.data);
  }, [showDecided, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCount = requests.filter((r) => r.status === 'open').length;
  const closeAndReload = async () => {
    setPanel(null);
    await load();
  };

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.bus.title')}
          subtitle={t('admin.bus.subtitle')}
          action={
            tab === 'routes' ? (
              <Button onClick={() => setPanel({ kind: 'route', route: null })}>
                <Plus className="size-4" aria-hidden />
                {t('admin.bus.route.add')}
              </Button>
            ) : tab === 'roster' ? (
              <Button onClick={() => setPanel({ kind: 'assign', student: null })} disabled={routes.length === 0}>
                <Plus className="size-4" aria-hidden />
                {t('admin.bus.roster.add')}
              </Button>
            ) : null
          }
        />
        {error ? <ErrorState message={error} onRetry={load} /> : null}

        <PageSurface className="p-1">
          <div role="tablist" aria-label={t('admin.bus.tab.label')} className="flex flex-wrap gap-1">
            {TABS.map((value) => {
              const selected = tab === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  id={`bus-tab-${value}`}
                  aria-selected={selected}
                  aria-controls={`bus-panel-${value}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTab(value)}
                  className={
                    selected
                      ? 'rounded-md bg-primary-muted px-4 py-2 text-sm font-medium text-primary'
                      : 'rounded-md px-4 py-2 text-sm text-muted-foreground transition-colors duration-[var(--duration-fast)] hover:bg-surface-sunken hover:text-text'
                  }
                >
                  {t(`admin.bus.tab.${value}`)}
                  {value === 'requests' && openCount > 0 ? ` (${openCount})` : ''}
                </button>
              );
            })}
          </div>
        </PageSurface>

        <div role="tabpanel" id={`bus-panel-${tab}`} aria-labelledby={`bus-tab-${tab}`} className="space-y-4">
          {tab === 'live' ? (
            <Suspense fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
              <BusLiveTab />
            </Suspense>
          ) : tab === 'boarding' ? (
            <BusBoardingTab routes={routes} />
          ) : tab === 'requests' ? (
            <RequestsTab
              loading={loading}
              requests={requests}
              showDecided={showDecided}
              onShowDecided={setShowDecided}
              onDecide={(request, decision) => setPanel({ kind: 'decide', request, decision })}
              map={map}
              routes={routes}
              onAddStop={(route, place) => setPanel({ kind: 'stop', route, stop: null, place })}
            />
          ) : tab === 'roster' ? (
            <RosterTab
              loading={loading}
              roster={roster}
              routes={routes}
              onMove={(row) =>
                setPanel({ kind: 'assign', student: row.student, routeId: row.route?.id, stopId: row.stop?.id })
              }
              onEnd={(row) => setPanel({ kind: 'end', row })}
            />
          ) : tab === 'fleet' ? (
            <BusFleetTab routes={routes} />
          ) : (
            <RoutesTab
              loading={loading}
              routes={routes}
              onError={setError}
              onChanged={load}
              onOpen={setPanel}
            />
          )}
        </div>
      </PageLayout>

      {panel?.kind === 'decide' ? (
        <DecidePanel
          request={panel.request}
          decision={panel.decision}
          routes={routes}
          onClose={() => setPanel(null)}
          onSaved={closeAndReload}
        />
      ) : null}
      {panel?.kind === 'assign' ? (
        <AssignPanel
          student={panel.student}
          initialRouteId={panel.routeId}
          initialStopId={panel.stopId}
          routes={routes}
          onClose={() => setPanel(null)}
          onSaved={closeAndReload}
        />
      ) : null}
      {panel?.kind === 'end' ? <EndPanel row={panel.row} onClose={() => setPanel(null)} onSaved={closeAndReload} /> : null}
      {panel?.kind === 'route' ? (
        <RoutePanel route={panel.route} onClose={() => setPanel(null)} onSaved={closeAndReload} />
      ) : null}
      {panel?.kind === 'status' ? (
        <StatusPanel route={panel.route} onClose={() => setPanel(null)} onSaved={closeAndReload} />
      ) : null}
      {panel?.kind === 'stop' ? (
        <StopPanel
          route={panel.route}
          stop={panel.stop}
          startPlace={panel.place}
          map={map}
          onClose={() => setPanel(null)}
          onSaved={closeAndReload}
        />
      ) : null}
      {panel?.kind === 'driver' ? <BusDriverLinkPanel route={panel.route} onClose={() => void closeAndReload()} /> : null}
    </AppShell>
  );
}

/** "Change stop → Market (Route 1)" — what the family asked for, in one line. */
function useRequestSummary() {
  const { t } = useTranslation();
  return (r: BusRequest) => {
    const target = r.stop && r.route ? `${r.stop.name} (${r.route.name})` : (r.place_text ?? '');
    return target ? `${t(`admin.bus.request.type.${r.type}`)} → ${target}` : t(`admin.bus.request.type.${r.type}`);
  };
}

function RequestsTab({
  loading,
  requests,
  showDecided,
  onShowDecided,
  onDecide,
  map,
  routes,
  onAddStop,
}: {
  map: MapConfig | null;
  routes: BusRoute[];
  onAddStop: (route: BusRoute, place: StopLocation) => void;
  loading: boolean;
  requests: AdminBusRequest[];
  showDecided: boolean;
  onShowDecided: (value: boolean) => void;
  onDecide: (request: AdminBusRequest, decision: 'approve' | 'reject') => void;
}) {
  const { t, i18n } = useTranslation();
  const summary = useRequestSummary();
  const [onMap, setOnMap] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <FieldSelect
          label={t('admin.bus.request.filter')}
          value={showDecided ? 'all' : 'open'}
          onChange={(value) => onShowDecided(value === 'all')}
          required={false}
          className="sm:w-52"
        >
          <FieldSelectItem value="open">{t('admin.bus.request.filterOpen')}</FieldSelectItem>
          <FieldSelectItem value="all">{t('admin.bus.request.filterAll')}</FieldSelectItem>
        </FieldSelect>
        <Button variant="ghost" aria-pressed={onMap} disabled={!map} onClick={() => setOnMap(!onMap)}>
          <MapPin className="size-4" aria-hidden />
          {t(onMap ? 'admin.bus.map.hide' : 'admin.bus.map.open')}
        </Button>
      </div>
      {onMap && map ? (
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
          <BusRequestMap config={map} requests={requests} routes={routes} onAddStop={onAddStop} />
        </Suspense>
      ) : null}
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.bus.col.student')}</TableHeadCell>
            <TableHeadCell>{t('admin.bus.col.request')}</TableHeadCell>
            <TableHeadCell>{t('admin.bus.col.current')}</TableHeadCell>
            <TableHeadCell>{t('admin.bus.col.asked')}</TableHeadCell>
            <TableHeadCell>{t('admin.bus.col.status')}</TableHeadCell>
            <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableSkeletonRows columns={6} rows={3} />
          ) : requests.length === 0 ? (
            <TableEmptyRow colSpan={6} message={t('admin.bus.request.empty')} />
          ) : (
            requests.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3">
                  <div className="text-text">{r.student.name}</div>
                  <div className="text-sm text-text-muted">
                    {[r.student.admission_no, classLabel(r.student)].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td className="px-4 py-3 text-text">
                  {summary(r)}
                  {r.note ? <div className="text-sm text-text-muted">“{r.note}”</div> : null}
                  {r.requested_by_count > 1 ? (
                    <div className="text-sm text-text-muted">
                      {t('admin.bus.request.guardians', { count: r.requested_by_count })}
                    </div>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-text-muted">
                  {r.current?.stop && r.current.route
                    ? `${r.current.stop.name} (${r.current.route.name})`
                    : t('admin.bus.notOnBus')}
                </td>
                <td className="px-4 py-3 text-text-muted">{r.created_at.slice(0, 10)}</td>
                <td className="px-4 py-3">
                  <Badge tone={requestStatusTone(r.status)}>{t(`admin.bus.request.status.${r.status}`)}</Badge>
                  {r.offer && r.status === 'offered' ? (
                    <div className="mt-1 text-sm text-text-muted">
                      {t('admin.bus.offer.until', { date: showDate(r.offer.answer_by, i18n.language) })}
                    </div>
                  ) : null}
                  {r.offer?.fee ? <div className="mt-1 text-sm text-text-muted">{feeText(r.offer.fee, t)}</div> : null}
                  {r.decision_note ? <div className="mt-1 text-sm text-text-muted">{r.decision_note}</div> : null}
                </td>
                <td className="px-4 py-3 text-center">
                  {r.status === 'open' ? (
                    <div className="flex justify-center gap-2">
                      <Button size="sm" onClick={() => onDecide(r, 'approve')}>
                        <Check className="size-4" aria-hidden />
                        {t('admin.bus.request.approve')}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => onDecide(r, 'reject')}>
                        <X className="size-4" aria-hidden />
                        {t('admin.bus.request.reject')}
                      </Button>
                    </div>
                  ) : r.status === 'offered' ? (
                    <Button size="sm" variant="ghost" onClick={() => onDecide(r, 'reject')}>
                      {t('admin.bus.offer.takeBack')}
                    </Button>
                  ) : (
                    <span className="text-sm text-text-muted">—</span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
    </>
  );
}

function RosterTab({
  loading,
  roster,
  routes,
  onMove,
  onEnd,
}: {
  loading: boolean;
  roster: BusRosterRow[];
  routes: BusRoute[];
  onMove: (row: BusRosterRow) => void;
  onEnd: (row: BusRosterRow) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [routeId, setRouteId] = useState('all');
  const rows = useMemo(
    () =>
      roster
        .filter((r) => routeId === 'all' || r.route?.id === routeId)
        .filter((r) =>
          matchesTableSearch(search, r.student.name, r.student.admission_no, classLabel(r.student), r.stop?.name),
        ),
    [roster, routeId, search],
  );
  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <TableSearch
            value={search}
            onChange={setSearch}
            label={t('roster.table.searchLabel')}
            placeholder={t('admin.bus.roster.search')}
          />
        </div>
        <FieldSelect
          label={t('admin.bus.col.route')}
          value={routeId}
          onChange={setRouteId}
          required={false}
          className="sm:w-52"
        >
          <FieldSelectItem value="all">{t('admin.bus.roster.allRoutes')}</FieldSelectItem>
          {routes.map((r) => (
            <FieldSelectItem key={r.id} value={r.id}>
              {r.name}
            </FieldSelectItem>
          ))}
        </FieldSelect>
      </div>
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.bus.col.student')}</TableHeadCell>
            <TableHeadCell>{t('admin.bus.col.route')}</TableHeadCell>
            <TableHeadCell>{t('admin.bus.col.stop')}</TableHeadCell>
            <TableHeadCell>{t('admin.bus.col.times')}</TableHeadCell>
            <TableHeadCell>{t('admin.bus.col.since')}</TableHeadCell>
            <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableSkeletonRows columns={6} rows={4} />
          ) : roster.length === 0 ? (
            <TableEmptyRow colSpan={6} message={t('admin.bus.roster.empty')} />
          ) : rows.length === 0 ? (
            <TableEmptyRow colSpan={6} message={t('roster.table.noMatches')} />
          ) : (
            rows.map((r) => (
              <tr key={r.student.id}>
                <td className="px-4 py-3">
                  <div className="text-text">{r.student.name}</div>
                  <div className="text-sm text-text-muted">
                    {[r.student.admission_no, classLabel(r.student)].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td className="px-4 py-3 text-text">{r.route?.name ?? '—'}</td>
                <td className="px-4 py-3 text-text">{r.stop?.name ?? '—'}</td>
                <td className="px-4 py-3 text-text-muted">{stopTimes(r.stop, t)}</td>
                <td className="px-4 py-3 text-text-muted">{r.started_on}</td>
                <td className="px-4 py-3 text-center">
                  <TableRowActionsMenu
                    triggerLabel={t('roster.table.openActionsFor', { name: r.student.name })}
                    triggerTitle={t('roster.table.openActions')}
                    actions={[
                      { id: 'move', label: t('admin.bus.roster.move'), icon: MapPin, onSelect: () => onMove(r) },
                      { id: 'end', label: t('admin.bus.roster.end'), icon: Ban, destructive: true, onSelect: () => onEnd(r) },
                    ]}
                  />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
    </>
  );
}

const feeText = (fee: { amount: number; per: string }, t: (key: string, opts?: Record<string, string>) => string) =>
  t(`admin.bus.offer.per.${fee.per}`, { amount: `₹${fee.amount.toLocaleString('en-IN')}` });

function stopTimes(stop: BusStop | null, t: (key: string, opts?: Record<string, string>) => string): string {
  if (!stop || (!stop.pickup_time && !stop.drop_time)) return '—';
  return [
    stop.pickup_time ? t('admin.bus.stop.pickupAt', { time: stop.pickup_time }) : null,
    stop.drop_time ? t('admin.bus.stop.dropAt', { time: stop.drop_time }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function RoutesTab({
  loading,
  routes,
  onError,
  onChanged,
  onOpen,
}: {
  loading: boolean;
  routes: BusRoute[];
  onError: (message: string | null) => void;
  onChanged: () => Promise<void>;
  onOpen: (panel: Panel) => void;
}) {
  const { t } = useTranslation();

  async function run(action: Promise<{ ok: boolean; body: unknown }>) {
    const res = await action;
    if (!res.ok) {
      onError(apiErrorMessage(res.body as never, t('admin.bus.error.save')));
      return;
    }
    onError(null);
    await onChanged();
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-40 w-full rounded-lg" />
        ))}
      </div>
    );
  }
  if (routes.length === 0) {
    return (
      <PageEmpty
        message={t('admin.bus.route.empty')}
        actionLabel={t('admin.bus.route.add')}
        onAction={() => onOpen({ kind: 'route', route: null })}
      />
    );
  }
  return (
    <div className="space-y-4">
      {routes.map((route) => (
        <PageSurface key={route.id} className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-text">
                {route.name}{' '}
                {!route.active ? <Badge tone="muted">{t('admin.bus.route.off')}</Badge> : null}
              </h2>
              {route.description ? <p className="text-sm text-text-muted">{route.description}</p> : null}
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-text-muted">
                <Badge tone={serviceStatusTone(route.service_status)}>
                  {t(`admin.bus.service.${route.service_status}`)}
                </Badge>
                {route.status_note ? <span>{route.status_note}</span> : null}
                <span>· {t('admin.bus.route.riders', { count: route.rider_count ?? 0 })}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={() => onOpen({ kind: 'status', route })}>
                {t('admin.bus.route.setStatus')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onOpen({ kind: 'driver', route })}>
                <LinkIcon className="size-4" aria-hidden />
                {t('admin.bus.link.open')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onOpen({ kind: 'route', route })}>
                <Pencil className="size-4" aria-hidden />
                {t('admin.bus.route.edit')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void run(busApi.updateRoute(route.id, { active: !route.active }))}
              >
                <Power className="size-4" aria-hidden />
                {route.active ? t('admin.bus.route.turnOff') : t('admin.bus.route.turnOn')}
              </Button>
            </div>
          </div>

          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-text-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">#</th>
                <th className="py-2 pr-4 font-medium">{t('admin.bus.col.stop')}</th>
                <th className="py-2 pr-4 font-medium">{t('admin.bus.stop.pickup')}</th>
                <th className="py-2 pr-4 font-medium">{t('admin.bus.stop.drop')}</th>
                <th className="py-2 text-right font-medium">{t('roster.students.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {route.stops.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-3 text-text-muted">
                    {t('admin.bus.stop.empty')}
                  </td>
                </tr>
              ) : (
                route.stops.map((stop, i) => (
                  <tr key={stop.id} className="border-t border-border">
                    <td className="py-2 pr-4 text-text-muted">{i + 1}</td>
                    <td className="py-2 pr-4 text-text">
                      {stop.name}
                      {stop.location ? null : (
                        <span className="block text-sm text-text-muted">{t('admin.bus.stop.notOnMap')}</span>
                      )}
                    </td>
                    <td className="py-2 pr-4 tabular-nums text-text">{stop.pickup_time ?? '—'}</td>
                    <td className="py-2 pr-4 tabular-nums text-text">{stop.drop_time ?? '—'}</td>
                    <td className="py-2 text-right">
                      <TableRowActionsMenu
                        triggerLabel={t('roster.table.openActionsFor', { name: stop.name })}
                        triggerTitle={t('roster.table.openActions')}
                        actions={[
                          {
                            id: 'edit',
                            label: t('admin.bus.stop.edit'),
                            icon: Pencil,
                            onSelect: () => onOpen({ kind: 'stop', route, stop }),
                          },
                          {
                            id: 'up',
                            label: t('admin.bus.stop.moveUp'),
                            icon: ArrowUp,
                            disabled: i === 0,
                            onSelect: () => void run(busApi.updateStop(route.id, stop.id, { move: 'up' })),
                          },
                          {
                            id: 'down',
                            label: t('admin.bus.stop.moveDown'),
                            icon: ArrowDown,
                            disabled: i === route.stops.length - 1,
                            onSelect: () => void run(busApi.updateStop(route.id, stop.id, { move: 'down' })),
                          },
                          {
                            id: 'remove',
                            label: t('admin.bus.stop.remove'),
                            icon: Trash2,
                            destructive: true,
                            onSelect: () => {
                              if (window.confirm(t('admin.bus.stop.confirmRemove', { name: stop.name }))) {
                                void run(busApi.removeStop(route.id, stop.id));
                              }
                            },
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <div className="mt-3">
            <Button size="sm" variant="ghost" onClick={() => onOpen({ kind: 'stop', route, stop: null })}>
              <Plus className="size-4" aria-hidden />
              {t('admin.bus.stop.add')}
            </Button>
          </div>
        </PageSurface>
      ))}
    </div>
  );
}

// --- Panels ---

function PanelFooter({
  onClose,
  formId,
  saving,
  label,
}: {
  onClose: () => void;
  formId: string;
  saving: boolean;
  label?: string;
}) {
  const { t } = useTranslation();
  return (
    <SidePanelFooter>
      <Button type="button" variant="ghost" onClick={onClose}>
        {t('roster.cancel')}
      </Button>
      <Button type="submit" form={formId} disabled={saving}>
        {label ?? t('roster.save')}
      </Button>
    </SidePanelFooter>
  );
}

/** Route + stop pickers shared by approve and assign. Only active routes with stops. */
function RouteStopFields({
  routes,
  routeId,
  stopId,
  onRoute,
  onStop,
  routeError,
  stopError,
}: {
  routes: BusRoute[];
  routeId: string;
  stopId: string;
  onRoute: (id: string) => void;
  onStop: (id: string) => void;
  routeError?: string | null;
  stopError?: string | null;
}) {
  const { t } = useTranslation();
  const usable = routes.filter((r) => r.active && r.stops.length > 0);
  const route = usable.find((r) => r.id === routeId);
  return (
    <>
      <FieldSelect
        label={t('admin.bus.col.route')}
        value={routeId}
        onChange={(value) => {
          onRoute(value);
          onStop('');
        }}
        placeholder={t('roster.select')}
        emptyMessage={t('admin.bus.route.noneUsable')}
        error={routeError}
      >
        {usable.map((r) => (
          <FieldSelectItem key={r.id} value={r.id}>
            {r.name}
          </FieldSelectItem>
        ))}
      </FieldSelect>
      <FieldSelect
        label={t('admin.bus.col.stop')}
        value={stopId}
        onChange={onStop}
        placeholder={t('roster.select')}
        disabled={!route}
        error={stopError}
      >
        {(route?.stops ?? []).map((s) => (
          <FieldSelectItem key={s.id} value={s.id}>
            {s.pickup_time ? `${s.name} · ${s.pickup_time}` : s.name}
          </FieldSelectItem>
        ))}
      </FieldSelect>
    </>
  );
}

function DecidePanel({
  request,
  decision,
  routes,
  onClose,
  onSaved,
}: {
  request: AdminBusRequest;
  decision: 'approve' | 'reject';
  routes: BusRoute[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const summary = useRequestSummary();
  const validation = useValidatedForm();
  const needsStop = decision === 'approve' && request.type !== 'leave';
  const [routeId, setRouteId] = useState(request.route?.id ?? '');
  const [stopId, setStopId] = useState(request.stop?.id ?? '');
  const [note, setNote] = useState('');
  // The office chose the stop, so the family should see it before anything changes.
  const [askFirst, setAskFirst] = useState(needsStop && (request.type === 'join' || request.type === 'new_stop'));
  const [amount, setAmount] = useState('');
  const [per, setPer] = useState<(typeof FEE_PERIODS)[number]>('month');
  const inDays = (days: number) => toLocalIsoDate(new Date(Date.now() + days * 86_400_000));
  const [answerBy, setAnswerBy] = useState(() => inDays(7));
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (askFirst && (!answerBy || (amount && !/^\d{1,6}$/.test(amount)))) {
      validation.setFormError(t('admin.bus.offer.invalid'));
      return;
    }
    if (needsStop && (!routeId || !stopId)) {
      validation.applyFieldErrors({
        ...(routeId ? {} : { route: t('form.validation.required') }),
        ...(stopId ? {} : { stop: t('form.validation.required') }),
      });
      return;
    }
    setSaving(true);
    const res = await busApi.decide(request.id, {
      decision: askFirst ? 'offer' : decision,
      ...(needsStop ? { route_id: routeId, stop_id: stopId } : {}),
      ...(askFirst ? { offer: { fee: amount ? { amount: Number(amount), per } : null, answer_by: answerBy } } : {}),
      note: note.trim() || null,
    });
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.bus.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={t(decision === 'approve' ? 'admin.bus.decide.approveTitle' : 'admin.bus.decide.rejectTitle')}
      onClose={onClose}
      footer={
        <PanelFooter
          onClose={onClose}
          formId="bus-decide-form"
          saving={saving}
          label={t(
            askFirst
              ? 'admin.bus.offer.send'
              : request.status === 'offered'
                ? 'admin.bus.offer.takeBack'
                : decision === 'approve'
                  ? 'admin.bus.request.approve'
                  : 'admin.bus.request.reject',
          )}
        />
      }
    >
      <form id="bus-decide-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <div className="space-y-1 text-sm">
          <p className="font-medium text-text">
            {request.student.name} · {classLabel(request.student)}
          </p>
          <p className="text-text">{summary(request)}</p>
          {request.note ? <p className="text-text-muted">“{request.note}”</p> : null}
        </div>
        {needsStop ? (
          <>
            {request.type === 'join' || request.type === 'new_stop' ? (
              <p className="text-sm text-text-muted">{t('admin.bus.decide.pickStopHint')}</p>
            ) : null}
            <RouteStopFields
              routes={routes}
              routeId={routeId}
              stopId={stopId}
              onRoute={setRouteId}
              onStop={setStopId}
              routeError={validation.fieldError('route')}
              stopError={validation.fieldError('stop')}
            />
            <label className="flex min-h-9 items-start gap-3 text-sm text-text">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0"
                checked={askFirst}
                onChange={(e) => setAskFirst(e.target.checked)}
              />
              <span>
                {t('admin.bus.offer.ask')}
                <span className="block text-text-muted">{t('admin.bus.offer.askHint')}</span>
              </span>
            </label>
            {askFirst ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label={t('admin.bus.offer.fee')}
                    inputMode="numeric"
                    value={amount}
                    maxLength={6}
                    onChange={(e) => setAmount(e.target.value.trim())}
                  />
                  <FieldSelect label={t('admin.bus.offer.period')} value={per} onChange={(v) => setPer(v as typeof per)}>
                    {FEE_PERIODS.map((p) => (
                      <FieldSelectItem key={p} value={p}>
                        {t(`admin.bus.offer.period.${p}`)}
                      </FieldSelectItem>
                    ))}
                  </FieldSelect>
                </div>
                <p className="text-sm text-text-muted">{t('admin.bus.offer.feeHint')}</p>
                <Input
                  label={t('admin.bus.offer.answerBy')}
                  type="date"
                  min={inDays(0)}
                  max={inDays(30)}
                  value={answerBy}
                  onChange={(e) => setAnswerBy(e.target.value)}
                  required
                />
              </>
            ) : null}
          </>
        ) : null}
        {decision === 'approve' && request.type === 'leave' ? (
          <p className="text-sm text-text-muted">{t('admin.bus.decide.leaveHint')}</p>
        ) : null}
        <Input
          label={t('admin.bus.decide.note')}
          hint={t('admin.bus.decide.noteHint')}
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </SidePanel>
  );
}

function AssignPanel({
  student,
  initialRouteId,
  initialStopId,
  routes,
  onClose,
  onSaved,
}: {
  student: BusStudent | null;
  initialRouteId?: string;
  initialStopId?: string;
  routes: BusRoute[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [studentId, setStudentId] = useState(student?.id ?? '');
  const [routeId, setRouteId] = useState(initialRouteId ?? '');
  const [stopId, setStopId] = useState(initialStopId ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (student) return;
    void (async () => {
      const [s, c] = await Promise.all([rosterApi.listStudents(), rosterApi.listClasses()]);
      if (s.ok) setStudents(s.body.items);
      if (c.ok) setClasses(c.body.items);
    })();
  }, [student]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const errors: Record<string, string> = {};
    if (!studentId) errors.studentId = t('form.validation.required');
    if (!routeId) errors.route = t('form.validation.required');
    if (!stopId) errors.stop = t('form.validation.required');
    if (Object.keys(errors).length > 0) {
      validation.applyFieldErrors(errors);
      return;
    }
    setSaving(true);
    const res = await busApi.assign(studentId, { route_id: routeId, stop_id: stopId });
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.bus.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={student ? t('admin.bus.roster.moveTitle', { name: student.name }) : t('admin.bus.roster.add')}
      onClose={onClose}
      footer={<PanelFooter onClose={onClose} formId="bus-assign-form" saving={saving} />}
    >
      <form id="bus-assign-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        {student ? null : (
          <StudentSearchField
            id="bus-student"
            label={t('admin.bus.col.student')}
            students={students}
            classes={classes}
            value={studentId}
            onChange={(value) => {
              setStudentId(value);
              validation.clearField('studentId');
            }}
            error={validation.fieldError('studentId')}
            highlighted={validation.isHighlighted('studentId')}
            shakeKey={validation.shakeKey('studentId')}
            required
          />
        )}
        <RouteStopFields
          routes={routes}
          routeId={routeId}
          stopId={stopId}
          onRoute={setRouteId}
          onStop={setStopId}
          routeError={validation.fieldError('route')}
          stopError={validation.fieldError('stop')}
        />
      </form>
    </SidePanel>
  );
}

function EndPanel({ row, onClose, onSaved }: { row: BusRosterRow; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await busApi.end(row.student.id, reason.trim() || null);
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.bus.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={t('admin.bus.roster.end')}
      onClose={onClose}
      footer={
        <PanelFooter onClose={onClose} formId="bus-end-form" saving={saving} label={t('admin.bus.roster.endConfirm')} />
      }
    >
      <form id="bus-end-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-text">{t('admin.bus.roster.endBody', { name: row.student.name })}</p>
        <Input
          label={t('admin.bus.roster.endReason')}
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
        />
      </form>
    </SidePanel>
  );
}

function RoutePanel({
  route,
  onClose,
  onSaved,
}: {
  route: BusRoute | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [name, setName] = useState(route?.name ?? '');
  const [description, setDescription] = useState(route?.description ?? '');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (!name.trim()) {
      validation.applyFieldErrors({ name: t('form.validation.required') });
      return;
    }
    setSaving(true);
    const body = { name: name.trim(), description: description.trim() || null };
    const res = route ? await busApi.updateRoute(route.id, body) : await busApi.createRoute(body);
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.bus.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={route ? t('admin.bus.route.edit') : t('admin.bus.route.add')}
      onClose={onClose}
      footer={<PanelFooter onClose={onClose} formId="bus-route-form" saving={saving} />}
    >
      <form id="bus-route-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          label={t('admin.bus.route.name')}
          placeholder={t('admin.bus.route.nameHint')}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          error={validation.fieldError('name')}
          required
        />
        <Input
          label={t('admin.bus.route.description')}
          placeholder={t('admin.bus.route.descriptionHint')}
          value={description}
          maxLength={300}
          onChange={(e) => setDescription(e.target.value)}
        />
      </form>
    </SidePanel>
  );
}

function StatusPanel({ route, onClose, onSaved }: { route: BusRoute; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [status, setStatus] = useState<BusServiceStatus>(route.service_status);
  const [note, setNote] = useState(route.status_note ?? '');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await busApi.updateRoute(route.id, { service_status: status, status_note: note.trim() || null });
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.bus.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={t('admin.bus.route.statusTitle', { name: route.name })}
      onClose={onClose}
      footer={<PanelFooter onClose={onClose} formId="bus-status-form" saving={saving} />}
    >
      <form id="bus-status-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-text-muted">{t('admin.bus.route.statusHint')}</p>
        <FieldSelect label={t('admin.bus.col.status')} value={status} onChange={(v) => setStatus(v as BusServiceStatus)}>
          {SERVICE_STATUSES.map((s) => (
            <FieldSelectItem key={s} value={s}>
              {t(`admin.bus.service.${s}`)}
            </FieldSelectItem>
          ))}
        </FieldSelect>
        <Input
          label={t('admin.bus.route.statusNote')}
          placeholder={t('admin.bus.route.statusNoteHint')}
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </SidePanel>
  );
}

function StopPanel({
  route,
  stop,
  startPlace,
  map,
  onClose,
  onSaved,
}: {
  route: BusRoute;
  stop: BusStop | null;
  startPlace?: StopLocation;
  map: MapConfig | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [name, setName] = useState(stop?.name ?? '');
  const [pickup, setPickup] = useState(stop?.pickup_time ?? '');
  const [drop, setDrop] = useState(stop?.drop_time ?? '');
  const [place, setPlace] = useState<StopLocation | null>(stop?.location ?? startPlace ?? null);
  // The other stops help to find the way on the map.
  const markers = useMemo(
    () => [
      ...route.stops.flatMap((s) =>
        s.location && s.id !== stop?.id
          ? [{ id: s.id, place: s.location, label: s.name, kind: 'faded' as const, named: true }]
          : [],
      ),
      ...(place ? [{ id: 'this', place, label: name || t('admin.bus.col.stop'), kind: 'stop' as const, named: true }] : []),
    ],
    [route.stops, stop?.id, place, name, t],
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (!name.trim()) {
      validation.applyFieldErrors({ name: t('form.validation.required') });
      return;
    }
    setSaving(true);
    const body = { name: name.trim(), pickup_time: pickup || null, drop_time: drop || null, location: place };
    const res = stop ? await busApi.updateStop(route.id, stop.id, body) : await busApi.addStop(route.id, body);
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.bus.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={stop ? t('admin.bus.stop.edit') : t('admin.bus.stop.addTo', { name: route.name })}
      onClose={onClose}
      footer={<PanelFooter onClose={onClose} formId="bus-stop-form" saving={saving} />}
    >
      <form id="bus-stop-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          label={t('admin.bus.stop.name')}
          placeholder={t('admin.bus.stop.nameHint')}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          error={validation.fieldError('name')}
          required
        />
        <Input label={t('admin.bus.stop.pickup')} type="time" value={pickup} onChange={(e) => setPickup(e.target.value)} />
        <Input label={t('admin.bus.stop.drop')} type="time" value={drop} onChange={(e) => setDrop(e.target.value)} />
        {map ? (
          <div className="space-y-2">
            <p className="text-sm font-medium text-text">{t('admin.bus.stop.place')}</p>
            <p className="text-sm text-text-muted">{t('admin.bus.stop.placeHint')}</p>
            <Suspense fallback={<Skeleton className="h-72 w-full rounded-lg" />}>
              <BusMap config={map} markers={markers} label={t('admin.bus.stop.place')} onPick={setPlace} className="h-72" />
            </Suspense>
            {place ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => setPlace(null)}>
                {t('admin.bus.stop.placeRemove')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </form>
    </SidePanel>
  );
}
