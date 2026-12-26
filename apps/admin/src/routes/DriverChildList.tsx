import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '../components/Button';
import type { Sent } from '../hooks/useDriverBus';
import type { DriverChild } from '../lib/bus-trip-api';

const BIG = 'h-auto min-h-14 w-full gap-2 whitespace-normal py-3 text-lg';

type Props = {
  title: string;
  /** Getting on (morning stops, school in the afternoon) or getting off (afternoon stops). */
  drop: boolean;
  /** False for a stop the bus has not reached: nobody is reported missing there yet. */
  reached: boolean;
  children: DriverChild[];
  busy: boolean;
  onSend: (ticked: string[]) => Promise<Sent>;
};

/** F51 — the children at one place. Nothing is sent before the whole list is, so a wrong tap can be taken back. */
export function DriverChildList({ title, drop, reached, children, busy, onSend }: Props) {
  const { t } = useTranslation();
  const shown = drop ? children.filter((c) => c.state !== 'missed') : children;
  const isDone = (c: DriverChild) => (drop ? c.state === 'off' : c.state === 'on' || c.state === 'off');
  const [ticked, setTicked] = useState(() => shown.filter(isDone).map((c) => c.id));
  const [sent, setSent] = useState<Sent | null>(null);
  const left = shown.filter((c) => !ticked.includes(c.id) && (c.expected || c.state === 'on'));

  const change = (ids: string[]) => {
    setSent(null);
    setTicked(ids);
  };

  async function send() {
    const names = left.map((c) => c.name).join(', ');
    const question = drop ? 'driver.list.confirmDrop' : 'driver.list.confirmMissed';
    if (reached && left.length > 0 && !window.confirm(t(question, { names }))) return;
    setSent(await onSend(ticked));
  }

  if (shown.length === 0) return <p className="text-text-muted">{t('driver.list.none')}</p>;
  return (
    <section className="space-y-2 rounded-lg border border-border bg-surface-elevated p-4" role="group" aria-label={title}>
      <h2 className="text-lg font-semibold text-text">{title}</h2>
      <p className="text-text-muted">{t(drop ? 'driver.list.hintDrop' : 'driver.list.hint')}</p>
      {shown.map((child) => (
        <label key={child.id} className="flex min-h-14 items-center gap-3 text-lg text-text">
          <input
            type="checkbox"
            className="size-7 shrink-0"
            checked={ticked.includes(child.id)}
            onChange={(e) =>
              change(e.target.checked ? [...ticked, child.id] : ticked.filter((id) => id !== child.id))
            }
          />
          <span>
            {child.name} <span className="text-text-muted">{child.class_label}</span>
            {child.expected ? null : (
              <span className="block text-sm text-text-muted">{t('driver.list.notExpected')}</span>
            )}
          </span>
        </label>
      ))}
      {left.length > 1 ? (
        <Button className={BIG} variant="ghost" onClick={() => change([...ticked, ...left.map((c) => c.id)])}>
          {t('driver.list.all')}
        </Button>
      ) : null}
      <Button className={BIG} disabled={busy} onClick={() => void send()}>
        {t('driver.list.send')}
      </Button>
      {sent === 'sent' || sent === 'kept' ? (
        <p role="status" className={sent === 'sent' ? 'text-success' : 'text-warning'}>
          {t(`driver.list.${sent}`)}
        </p>
      ) : null}
    </section>
  );
}
