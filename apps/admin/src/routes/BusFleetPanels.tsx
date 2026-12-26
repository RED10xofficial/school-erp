import { FormEvent, ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import type { BusRoute } from '../lib/bus-api';
import {
  busFleetApi,
  fleetError,
  PAPERS,
  VIDYA_STEPS,
  type Driver,
  type Fleet,
  type OfficeDriverLeave,
  type Vehicle,
} from '../lib/bus-fleet-api';
import type { ApiResult } from '../lib/request';
import { toLocalIsoDate } from '../lib/utils';

export type FleetPanel =
  | { kind: 'vehicle'; vehicle: Vehicle | null }
  | { kind: 'driver'; driver: Driver | null }
  | { kind: 'relief'; routeId?: string; from?: string; to?: string }
  | { kind: 'leave'; leave: OfficeDriverLeave }
  | { kind: 'phones' };

type Common = { onClose: () => void; onSaved: (fleet: Fleet) => void };
const NONE = 'none';

function FormPanel({
  title,
  label,
  ready,
  save,
  onClose,
  onDone,
  children,
}: {
  title: string;
  label?: string;
  ready: boolean;
  save: () => Promise<ApiResult<Fleet>>;
  onClose: () => void;
  onDone: (fleet: Fleet) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return setError('admin.bus.fleet.error.missing');
    setBusy(true);
    const res = await save();
    setBusy(false);
    if (!res.ok) return setError(fleetError(res));
    onDone(res.body);
  }

  return (
    <SidePanel
      title={title}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="bus-fleet-form" disabled={busy}>
            {label ?? t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="bus-fleet-form" noValidate className="space-y-4" onSubmit={(e) => void submit(e)}>
        {error ? <ErrorState message={t(error)} /> : null}
        {children}
      </form>
    </SidePanel>
  );
}

function RouteField({
  routes,
  value,
  onChange,
  optional = false,
}: {
  routes: BusRoute[];
  value: string | null;
  onChange: (id: string | null) => void;
  optional?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <FieldSelect
      label={t('admin.bus.col.route')}
      value={value ?? (optional ? NONE : '')}
      onChange={(id) => onChange(id === NONE ? null : id)}
      placeholder={t('roster.select')}
      required={!optional}
    >
      {optional ? <FieldSelectItem value={NONE}>{t('admin.bus.fleet.noRoute')}</FieldSelectItem> : null}
      {routes.map((r) => (
        <FieldSelectItem key={r.id} value={r.id}>
          {r.name}
        </FieldSelectItem>
      ))}
    </FieldSelect>
  );
}

export function VehiclePanel({
  vehicle,
  routes,
  onClose,
  onSaved,
}: Common & { vehicle: Vehicle | null; routes: BusRoute[] }) {
  const { t } = useTranslation();
  const [number, setNumber] = useState(vehicle?.number ?? '');
  const [routeId, setRouteId] = useState(vehicle?.route_id ?? null);
  const [papers, setPapers] = useState(
    vehicle?.papers ?? { fitness: null, insurance: null, permit: null, pollution: null, tax: null }
  );
  const [vidya, setVidya] = useState(vehicle?.vidya ?? []);
  return (
    <FormPanel
      title={t(vehicle ? 'admin.bus.fleet.vehicle.edit' : 'admin.bus.fleet.vehicle.add')}
      ready={Boolean(number.trim())}
      save={() => busFleetApi.saveVehicle(vehicle?.id ?? null, { number, route_id: routeId, papers, vidya })}
      onClose={onClose}
      onDone={(fleet) => {
        onSaved(fleet);
        onClose();
      }}
    >
      <Input
        label={t('admin.bus.fleet.vehicle.number')}
        placeholder="KL 07 AB 1234"
        value={number}
        maxLength={20}
        onChange={(e) => setNumber(e.target.value)}
        required
      />
      <RouteField routes={routes} value={routeId} onChange={setRouteId} optional />
      <fieldset className="space-y-3">
        <legend className="pb-1 text-sm font-medium text-text">{t('admin.bus.fleet.vehicle.papers')}</legend>
        <p className="text-sm text-text-muted">{t('admin.bus.fleet.vehicle.papersHint')}</p>
        {PAPERS.map((paper) => (
          <Input
            key={paper}
            type="date"
            label={t(`admin.bus.fleet.paper.${paper}`)}
            value={papers[paper] ?? ''}
            onChange={(e) => setPapers({ ...papers, [paper]: e.target.value || null })}
          />
        ))}
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="pb-1 text-sm font-medium text-text">{t('admin.bus.fleet.vidya.title')}</legend>
        {VIDYA_STEPS.map((step) => (
          <label key={step} className="flex min-h-9 items-start gap-3 text-sm text-text">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0"
              checked={vidya.includes(step)}
              onChange={(e) => setVidya(e.target.checked ? [...vidya, step] : vidya.filter((s) => s !== step))}
            />
            {t(`admin.bus.fleet.vidya.step.${step}`)}
          </label>
        ))}
      </fieldset>
    </FormPanel>
  );
}

export function DriverPanel({
  driver,
  routes,
  onClose,
  onSaved,
}: Common & { driver: Driver | null; routes: BusRoute[] }) {
  const { t } = useTranslation();
  const [name, setName] = useState(driver?.name ?? '');
  const [phone, setPhone] = useState(driver?.phone ?? '');
  const [licence, setLicence] = useState(driver?.licence_until ?? '');
  const [routeId, setRouteId] = useState(driver?.route_id ?? null);
  const leaves = driver?.route_id && driver.route_id !== routeId;
  return (
    <FormPanel
      title={t(driver ? 'admin.bus.fleet.driver.edit' : 'admin.bus.fleet.driver.add')}
      ready={Boolean(name.trim() && phone.trim())}
      save={() =>
        busFleetApi.saveDriver(driver?.id ?? null, { name, phone, licence_until: licence || null, route_id: routeId })
      }
      onClose={onClose}
      onDone={(fleet) => {
        onSaved(fleet);
        onClose();
      }}
    >
      <p className="text-sm text-text-muted">{t('admin.bus.fleet.driver.tell')}</p>
      <Input
        label={t('admin.bus.fleet.driver.name')}
        value={name}
        maxLength={80}
        onChange={(e) => setName(e.target.value)}
        required
      />
      <Input
        label={t('admin.bus.fleet.driver.phone')}
        type="tel"
        value={phone}
        maxLength={20}
        onChange={(e) => setPhone(e.target.value)}
        required
      />
      <Input
        label={t('admin.bus.fleet.driver.licence')}
        type="date"
        value={licence}
        onChange={(e) => setLicence(e.target.value)}
      />
      <RouteField routes={routes} value={routeId} onChange={setRouteId} optional />
      {leaves ? <p className="text-sm text-warning">{t('admin.bus.fleet.driver.linkEnds')}</p> : null}
    </FormPanel>
  );
}

export function ReliefPanel({
  start,
  fleet,
  routes,
  onClose,
  onSaved,
}: Common & { start: { routeId?: string; from?: string; to?: string }; fleet: Fleet; routes: BusRoute[] }) {
  const { t } = useTranslation();
  const today = toLocalIsoDate(new Date());
  const later = (date = today) => (date > today ? date : today);
  const [routeId, setRouteId] = useState<string | null>(start.routeId ?? null);
  const [driverId, setDriverId] = useState('');
  const [from, setFrom] = useState(later(start.from));
  const [to, setTo] = useState(later(start.to));
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const active = routes.filter((r) => r.active);
  const drivers = fleet.drivers.filter((d) => !routeId || d.route_id !== routeId);
  const driver = fleet.drivers.find((d) => d.id === driverId);

  if (link) {
    return (
      <SidePanel title={t('admin.bus.fleet.relief.linkTitle')} onClose={onClose}>
        <div className="space-y-4 text-sm text-text">
          <p>{t('admin.bus.fleet.relief.linkHow', { name: driver?.name ?? '', phone: driver?.phone ?? '' })}</p>
          <Input label={t('admin.bus.link.label')} value={link} readOnly onFocus={(e) => e.target.select()} />
          <Button
            onClick={() =>
              void navigator.clipboard.writeText(link).then(
                () => setCopied(true),
                () => setCopied(false)
              )
            }
          >
            {t(copied ? 'admin.bus.link.copied' : 'admin.bus.link.copy')}
          </Button>
          <p className="text-text-muted">{t('admin.bus.link.once')}</p>
        </div>
      </SidePanel>
    );
  }
  return (
    <FormPanel
      title={t('admin.bus.fleet.relief.add')}
      ready={Boolean(routeId && driverId && from && to)}
      save={async () => {
        const res = await busFleetApi.addRelief({ route_id: routeId!, driver_id: driverId, from, to });
        if (res.ok) setLink(`${window.location.origin}/driver#${res.body.key}`);
        return res;
      }}
      onClose={onClose}
      onDone={onSaved}
    >
      <p className="text-sm text-text-muted">{t('admin.bus.fleet.relief.how')}</p>
      <RouteField routes={active} value={routeId} onChange={setRouteId} />
      <FieldSelect
        label={t('admin.bus.fleet.relief.driver')}
        value={driverId}
        onChange={setDriverId}
        placeholder={t('roster.select')}
        emptyMessage={t('admin.bus.fleet.driver.empty')}
      >
        {drivers.map((d) => {
          const own = routes.find((r) => r.id === d.route_id)?.name;
          return (
            <FieldSelectItem key={d.id} value={d.id}>
              {own ? t('admin.bus.fleet.relief.drives', { name: d.name, route: own }) : d.name}
            </FieldSelectItem>
          );
        })}
      </FieldSelect>
      <Input
        label={t('driver.leave.from')}
        type="date"
        min={today}
        value={from}
        onChange={(e) => setFrom(e.target.value)}
        required
      />
      <Input
        label={t('driver.leave.to')}
        type="date"
        min={from}
        value={to}
        onChange={(e) => setTo(e.target.value)}
        required
      />
      <p className="text-sm text-text-muted">{t('admin.bus.fleet.relief.families')}</p>
    </FormPanel>
  );
}

export function LeaveAnswerPanel({
  leave,
  name,
  days,
  onClose,
  onSaved,
}: Common & { leave: OfficeDriverLeave; name: string; days: string }) {
  const { t } = useTranslation();
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
  const [note, setNote] = useState('');
  return (
    <FormPanel
      title={t('admin.bus.fleet.leave.answer')}
      ready
      save={() => busFleetApi.answerLeave(leave.id, decision, note.trim() || null)}
      onClose={onClose}
      onDone={(fleet) => {
        onSaved(fleet);
        onClose();
      }}
    >
      <p className="text-sm font-medium text-text">
        {name} · {days}
      </p>
      <FieldSelect
        label={t('admin.bus.fleet.leave.decision')}
        value={decision}
        onChange={(v) => setDecision(v as typeof decision)}
      >
        <FieldSelectItem value="approve">{t('admin.bus.request.approve')}</FieldSelectItem>
        <FieldSelectItem value="reject">{t('admin.bus.request.reject')}</FieldSelectItem>
      </FieldSelect>
      <Input
        label={t('admin.bus.fleet.leave.note')}
        hint={t('admin.bus.fleet.leave.noteHint')}
        value={note}
        maxLength={200}
        onChange={(e) => setNote(e.target.value)}
      />
    </FormPanel>
  );
}

/** Shown on the screen, not as a file: a list of phone numbers must not stay behind in "Downloads". */
export function GuardianPhonesPanel({ routes, onClose }: { routes: BusRoute[]; onClose: () => void }) {
  const { t } = useTranslation();
  const [routeId, setRouteId] = useState<string | null>(null);
  const [found, setFound] = useState<{ data: { name: string; phone: string }[]; without_phone: string[] } | null>(null);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  async function show() {
    if (!routeId) return;
    const res = await busFleetApi.guardianPhones(routeId);
    setError(!res.ok);
    setFound(res.ok ? res.body : null);
    setCopied(false);
  }

  return (
    <SidePanel title={t('admin.bus.fleet.phones.title')} onClose={onClose}>
      <div className="space-y-4 text-sm text-text">
        <p>{t('admin.bus.fleet.phones.how')}</p>
        <p className="text-text-muted">{t('admin.bus.fleet.phones.logged')}</p>
        <RouteField
          routes={routes}
          value={routeId}
          onChange={(id) => {
            setRouteId(id);
            setFound(null);
          }}
        />
        <Button disabled={!routeId} onClick={() => void show()}>
          {t('admin.bus.fleet.phones.show')}
        </Button>
        {error ? <ErrorState message={t('admin.bus.error.load')} /> : null}
        {found ? (
          <>
            {found.data.length === 0 ? <p>{t('admin.bus.fleet.phones.none')}</p> : null}
            <ul className="divide-y divide-border">
              {found.data.map((g) => (
                <li key={g.phone + g.name} className="flex justify-between gap-3 py-2">
                  <span>{g.name}</span>
                  <span className="tabular-nums">{g.phone}</span>
                </li>
              ))}
            </ul>
            {found.data.length > 0 ? (
              <Button
                variant="ghost"
                onClick={() =>
                  void navigator.clipboard.writeText(found.data.map((g) => g.phone).join('\n')).then(
                    () => setCopied(true),
                    () => setCopied(false)
                  )
                }
              >
                {t(copied ? 'admin.bus.link.copied' : 'admin.bus.fleet.phones.copy')}
              </Button>
            ) : null}
            {found.without_phone.length > 0 ? (
              <p className="text-warning">
                {t('admin.bus.fleet.phones.without', { names: found.without_phone.join(', ') })}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}
