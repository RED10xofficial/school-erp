import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import type { DriverBus } from '../lib/bus-trip-api';
import { showDate } from '../lib/bus-fleet-api';
import { toLocalIsoDate } from '../lib/utils';

const BIG = 'h-auto min-h-14 w-full gap-2 whitespace-normal py-3 text-lg';
const TONE = { open: 'default', approved: 'success', rejected: 'error' } as const;

type Props = {
  leaves: NonNullable<DriverBus['leaves']>;
  busy: boolean;
  onAsk: (from: string, to: string) => Promise<boolean>;
  onCancel: (id: string) => Promise<boolean>;
};

/** F60 — the driver asks for days off. No reason is asked for, so that nobody writes about an illness. */
export function DriverLeave({ leaves, busy, onAsk, onCancel }: Props) {
  const { t, i18n } = useTranslation();
  const today = toLocalIsoDate(new Date());
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);

  const field = (label: string, value: string, min: string, set: (value: string) => void) => (
    <label className="block text-text">
      {label}
      <input
        type="date"
        className="mt-1 block min-h-14 w-full rounded-md border border-border bg-surface-elevated px-3 text-lg text-text"
        value={value}
        min={min}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );

  return (
    <section className="space-y-3 border-t border-border pt-5">
      <h2 className="text-lg font-semibold text-text">{t('driver.leave.title')}</h2>
      {leaves.map((leave) => (
        <div key={leave.id} className="space-y-2 rounded-lg border border-border bg-surface-elevated p-4">
          <p className="flex flex-wrap items-center justify-between gap-2 text-text">
            {showDate(leave.from, i18n.language)}
            {leave.to !== leave.from ? ` – ${showDate(leave.to, i18n.language)}` : ''}
            <Badge tone={TONE[leave.status]}>{t(`driver.leave.status.${leave.status}`)}</Badge>
          </p>
          {leave.note ? <p className="text-text-muted">{leave.note}</p> : null}
          {leave.status === 'open' ? (
            <Button variant="ghost" className="min-h-12 w-full" disabled={busy} onClick={() => void onCancel(leave.id)}>
              {t('driver.leave.cancel')}
            </Button>
          ) : null}
        </div>
      ))}
      <Button className={BIG} variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t('driver.leave.ask')}
      </Button>
      {open ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void onAsk(from, to).then((ok) => ok && setOpen(false));
          }}
        >
          {field(t('driver.leave.from'), from, today, (value) => {
            setFrom(value);
            if (to < value) setTo(value);
          })}
          {field(t('driver.leave.to'), to, from, setTo)}
          <p className="text-text-muted">{t('driver.leave.noReason')}</p>
          <Button type="submit" className={BIG} disabled={busy || !from || !to || to < from}>
            {t('driver.leave.send')}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
