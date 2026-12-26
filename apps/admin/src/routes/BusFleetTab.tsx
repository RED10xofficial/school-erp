import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { PageSurface } from '../components/PageLayout';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { Skeleton } from '@/components/ui/skeleton';
import type { BusRoute } from '../lib/bus-api';
import { busFleetApi, fleetError, PAPERS, showDate, VIDYA_STEPS, type Fleet } from '../lib/bus-fleet-api';
import type { ApiResult } from '../lib/request';
import {
  DriverPanel,
  GuardianPhonesPanel,
  LeaveAnswerPanel,
  ReliefPanel,
  VehiclePanel,
  type FleetPanel,
} from './BusFleetPanels';

/** F60 — the buses and their papers, the drivers, relief drivers, and leave the drivers ask for. */
export function BusFleetTab({ routes }: { routes: BusRoute[] }) {
  const { t, i18n } = useTranslation();
  const [fleet, setFleet] = useState<Fleet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<FleetPanel | null>(null);

  const load = useCallback(async () => {
    const res = await busFleetApi.get();
    setError(res.ok ? null : 'admin.bus.error.load');
    if (res.ok) setFleet(res.body);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!fleet)
    return error ? (
      <ErrorState message={t(error)} onRetry={() => void load()} />
    ) : (
      <Skeleton className="h-64 w-full rounded-lg" />
    );

  const date = (iso: string) => showDate(iso, i18n.language);
  const days = ({ from, to }: { from: string; to: string }) =>
    from === to ? date(from) : `${date(from)} – ${date(to)}`;
  const routeName = (id: string | null) => routes.find((r) => r.id === id)?.name ?? t('admin.bus.fleet.noRoute');
  const driverName = (id: string | null) =>
    fleet.drivers.find((d) => d.id === id)?.name ?? t('admin.bus.fleet.unknownDriver');
  const saved = (next: Fleet) => {
    setFleet(next);
    setError(null);
  };
  const remove = async (question: string, action: () => Promise<ApiResult<Fleet>>) => {
    if (!window.confirm(question)) return;
    const res = await action();
    if (res.ok) saved(res.body);
    else setError(fleetError(res));
  };
  const heading = (title: string, add?: { label: string; panel: FleetPanel; disabled?: boolean }) => (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold text-text">{t(title)}</h2>
      {add ? (
        <Button size="sm" variant="ghost" disabled={add.disabled} onClick={() => setPanel(add.panel)}>
          <Plus className="size-4" aria-hidden />
          {t(add.label)}
        </Button>
      ) : null}
    </div>
  );
  const none = (key: string) => <p className="text-sm text-text-muted">{t(key)}</p>;

  return (
    <>
      {error ? <ErrorState message={t(error)} /> : null}

      {fleet.due.length > 0 ? (
        <PageSurface className="space-y-2 p-4">
          {heading('admin.bus.fleet.due.title')}
          <ul className="divide-y divide-border">
            {fleet.due.map((row) => (
              <li
                key={row.id + row.paper}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-text"
              >
                <span>
                  <span className="font-medium">{row.name}</span> · {t(`admin.bus.fleet.paper.${row.paper}`)} ·{' '}
                  {date(row.until)}
                </span>
                <Badge tone={row.days < 0 ? 'error' : 'warning'}>
                  {row.days < 0
                    ? t('admin.bus.fleet.due.over')
                    : row.days === 0
                      ? t('admin.bus.fleet.due.today')
                      : t('admin.bus.fleet.due.days', { count: row.days })}
                </Badge>
              </li>
            ))}
          </ul>
        </PageSurface>
      ) : null}

      <PageSurface className="space-y-3 p-4">
        {heading('admin.bus.fleet.leave.title')}
        {fleet.leaves.length === 0 ? none('admin.bus.fleet.leave.empty') : null}
        {fleet.leaves.map((leave) => (
          <div
            key={leave.id}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm text-text"
          >
            <span>
              <span className="font-medium">{driverName(leave.driver_id)}</span> · {routeName(leave.route_id)} ·{' '}
              {days(leave)}
              {leave.note ? <span className="block text-text-muted">{leave.note}</span> : null}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              {leave.status === 'open' ? (
                <Button size="sm" onClick={() => setPanel({ kind: 'leave', leave })}>
                  {t('admin.bus.fleet.leave.answer')}
                </Button>
              ) : (
                <Badge tone={leave.status === 'approved' ? 'success' : 'error'}>
                  {t(`driver.leave.status.${leave.status}`)}
                </Badge>
              )}
              {leave.status === 'approved' &&
              !fleet.covers.some((c) => c.route_id === leave.route_id && c.from <= leave.to && leave.from <= c.to) ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setPanel({ kind: 'relief', routeId: leave.route_id, from: leave.from, to: leave.to })}
                >
                  {t('admin.bus.fleet.relief.choose')}
                </Button>
              ) : null}
            </span>
          </div>
        ))}
      </PageSurface>

      <PageSurface className="space-y-3 p-4">
        {heading('admin.bus.fleet.relief.title', {
          label: 'admin.bus.fleet.relief.add',
          panel: { kind: 'relief' },
          disabled: fleet.drivers.length === 0 || routes.length === 0,
        })}
        <p className="text-sm text-text-muted">{t('admin.bus.fleet.relief.how')}</p>
        {fleet.covers.map((cover) => (
          <div
            key={cover.id}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm text-text"
          >
            <span>
              <span className="font-medium">{driverName(cover.driver_id)}</span> · {routeName(cover.route_id)} ·{' '}
              {days(cover)}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void remove(t('admin.bus.fleet.relief.removeConfirm'), () => busFleetApi.removeRelief(cover.id))
              }
            >
              {t('admin.bus.fleet.relief.remove')}
            </Button>
          </div>
        ))}
      </PageSurface>

      <PageSurface className="space-y-3 overflow-x-auto p-4">
        {heading('admin.bus.fleet.vehicle.title', {
          label: 'admin.bus.fleet.vehicle.add',
          panel: { kind: 'vehicle', vehicle: null },
        })}
        {fleet.vehicles.length === 0 ? (
          none('admin.bus.fleet.vehicle.empty')
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-text-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('admin.bus.fleet.vehicle.number')}</th>
                <th className="py-2 pr-4 font-medium">{t('admin.bus.col.route')}</th>
                {PAPERS.map((paper) => (
                  <th key={paper} className="py-2 pr-4 font-medium">
                    {t(`admin.bus.fleet.paper.${paper}`)}
                  </th>
                ))}
                <th className="py-2 pr-4 font-medium">{t('admin.bus.fleet.vidya.short')}</th>
                <th className="py-2 text-right font-medium">{t('roster.students.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {fleet.vehicles.map((v) => (
                <tr key={v.id} className="border-t border-border">
                  <td className="whitespace-nowrap py-2 pr-4 font-medium text-text">{v.number}</td>
                  <td className="py-2 pr-4 text-text">{routeName(v.route_id)}</td>
                  {PAPERS.map((paper) => {
                    const until = v.papers[paper];
                    const due = fleet.due.find((d) => d.id === v.id && d.paper === paper);
                    return (
                      <td
                        key={paper}
                        className={`whitespace-nowrap py-2 pr-4 ${due ? (due.days < 0 ? 'text-error' : 'text-warning') : 'text-text'}`}
                      >
                        {until ? date(until) : '—'}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap py-2 pr-4 text-text">
                    {t('admin.bus.fleet.vidya.count', { done: v.vidya.length, all: VIDYA_STEPS.length })}
                  </td>
                  <td className="py-2 text-right">
                    <TableRowActionsMenu
                      triggerLabel={t('roster.table.openActionsFor', { name: v.number })}
                      triggerTitle={t('roster.table.openActions')}
                      actions={[
                        {
                          id: 'edit',
                          label: t('admin.bus.fleet.vehicle.edit'),
                          icon: Pencil,
                          onSelect: () => setPanel({ kind: 'vehicle', vehicle: v }),
                        },
                        {
                          id: 'remove',
                          label: t('admin.bus.fleet.vehicle.remove'),
                          icon: Trash2,
                          destructive: true,
                          onSelect: () =>
                            void remove(t('admin.bus.fleet.vehicle.removeConfirm', { name: v.number }), () =>
                              busFleetApi.removeVehicle(v.id)
                            ),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </PageSurface>

      <PageSurface className="space-y-3 p-4">
        {heading('admin.bus.fleet.driver.title', {
          label: 'admin.bus.fleet.driver.add',
          panel: { kind: 'driver', driver: null },
        })}
        <p className="text-sm text-text-muted">{t('admin.bus.fleet.driver.privacy')}</p>
        {fleet.drivers.length === 0 ? none('admin.bus.fleet.driver.empty') : null}
        {fleet.drivers.map((d) => (
          <div
            key={d.id}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm text-text"
          >
            <span>
              <span className="font-medium">{d.name}</span> · {d.phone} · {routeName(d.route_id)}
              {d.licence_until ? ` · ${t('admin.bus.fleet.paper.licence')} ${date(d.licence_until)}` : ''}
            </span>
            <TableRowActionsMenu
              triggerLabel={t('roster.table.openActionsFor', { name: d.name })}
              triggerTitle={t('roster.table.openActions')}
              actions={[
                {
                  id: 'edit',
                  label: t('admin.bus.fleet.driver.edit'),
                  icon: Pencil,
                  onSelect: () => setPanel({ kind: 'driver', driver: d }),
                },
                {
                  id: 'remove',
                  label: t('admin.bus.fleet.driver.remove'),
                  icon: Trash2,
                  destructive: true,
                  onSelect: () =>
                    void remove(t('admin.bus.fleet.driver.removeConfirm', { name: d.name }), () =>
                      busFleetApi.removeDriver(d.id)
                    ),
                },
              ]}
            />
          </div>
        ))}
      </PageSurface>

      <PageSurface className="space-y-3 p-4">
        {heading('admin.bus.fleet.vidya.title')}
        <p className="text-sm text-text">{t('admin.bus.fleet.vidya.what')}</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-text">
          {VIDYA_STEPS.map((step) => (
            <li key={step}>{t(`admin.bus.fleet.vidya.step.${step}`)}</li>
          ))}
        </ol>
        <p className="text-sm text-text-muted">{t('admin.bus.fleet.vidya.note')}</p>
        <Button size="sm" variant="ghost" disabled={routes.length === 0} onClick={() => setPanel({ kind: 'phones' })}>
          {t('admin.bus.fleet.phones.open')}
        </Button>
      </PageSurface>

      {panel?.kind === 'vehicle' ? (
        <VehiclePanel vehicle={panel.vehicle} routes={routes} onClose={() => setPanel(null)} onSaved={saved} />
      ) : null}
      {panel?.kind === 'driver' ? (
        <DriverPanel driver={panel.driver} routes={routes} onClose={() => setPanel(null)} onSaved={saved} />
      ) : null}
      {panel?.kind === 'relief' ? (
        <ReliefPanel start={panel} fleet={fleet} routes={routes} onClose={() => setPanel(null)} onSaved={saved} />
      ) : null}
      {panel?.kind === 'leave' ? (
        <LeaveAnswerPanel
          leave={panel.leave}
          name={driverName(panel.leave.driver_id)}
          days={days(panel.leave)}
          onClose={() => setPanel(null)}
          onSaved={saved}
        />
      ) : null}
      {panel?.kind === 'phones' ? <GuardianPhonesPanel routes={routes} onClose={() => setPanel(null)} /> : null}
    </>
  );
}
