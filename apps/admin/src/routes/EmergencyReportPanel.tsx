import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { SidePanel } from '../components/SidePanel';
import { formatAnnouncementWhen } from '../lib/announcements-display';
import { emergencyApi, type Emergency, type EmergencyRow } from '../lib/emergency-api';

type Show = 'waiting' | 'seen';

/** F45 — who has not confirmed yet, with the number to phone. */
export function EmergencyReportPanel({ message, onClose }: { message: Emergency; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<EmergencyRow[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [show, setShow] = useState<Show>('waiting');
  const run = useRef(0);

  const load = useCallback(async () => {
    run.current += 1;
    const mine = run.current;
    setState('loading');
    const all: EmergencyRow[] = [];
    let offset: number | null = 0;
    // A large school comes in parts; the first ones are shown at once.
    while (offset !== null) {
      const res: Awaited<ReturnType<typeof emergencyApi.report>> = await emergencyApi.report(message.id, offset);
      if (run.current !== mine) return;
      if (!res.ok) {
        setState('failed');
        return;
      }
      all.push(...res.body.rows);
      setRows([...all]);
      offset = res.body.next_offset;
    }
    setState('ready');
  }, [message.id]);

  useEffect(() => {
    void load();
    return () => {
      run.current += 1;
    };
  }, [load]);

  const seen = rows.filter((r) => r.seen_at).length;
  const shown = rows.filter((r) => (show === 'seen') === (r.seen_at !== null));

  return (
    <SidePanel title={t('admin.emergency.report.title')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {state === 'failed' ? (
          <ErrorState message={t('admin.emergency.error.report')} onRetry={() => void load()} />
        ) : null}
        <p role="status" className="text-sm text-text">
          {state === 'loading'
            ? t('admin.emergency.report.loading')
            : t('admin.emergency.report.count', { seen, total: rows.length })}
        </p>
        <p className="text-sm text-muted-foreground">{t('admin.emergency.report.hint')}</p>
        <FieldSelect
          label={t('admin.emergency.report.show')}
          value={show}
          onChange={(value) => setShow(value as Show)}
          options={(['waiting', 'seen'] as const).map((value) => ({
            value,
            label: t(`admin.emergency.report.show.${value}`),
          }))}
        />
        {state === 'ready' && shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t(`admin.emergency.report.none.${show}`)}</p>
        ) : null}
        <ul className="divide-y divide-border">
          {shown.map((row) => (
            <li key={`${row.kind}-${row.id}`} className="flex items-start justify-between gap-3 py-3 text-sm">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-medium text-text">
                  {row.name}
                  <span className="font-normal text-muted-foreground">
                    {' · '}
                    {row.kind === 'teacher' ? t('admin.emergency.report.teacher') : row.class_label}
                  </span>
                </p>
                {row.seen_at ? (
                  <p className="text-muted-foreground">
                    {[row.seen_by, formatAnnouncementWhen(row.seen_at, i18n.language)].filter(Boolean).join(' · ')}
                  </p>
                ) : row.kind === 'family' ? (
                  <p className="text-muted-foreground">
                    {row.guardian ?? t('admin.emergency.report.noGuardian')}
                    {row.guardian ? ' · ' : ''}
                    {row.phone ? (
                      <a className="text-primary underline" href={`tel:${row.phone}`}>
                        {row.phone}
                      </a>
                    ) : row.guardian ? (
                      t('admin.emergency.report.noPhone')
                    ) : null}
                  </p>
                ) : null}
              </div>
              {row.no_app ? <Badge tone="warning">{t('admin.emergency.report.noApp')}</Badge> : null}
            </li>
          ))}
        </ul>
        <div>
          <Button type="button" variant="secondary" disabled={state === 'loading'} onClick={() => void load()}>
            {t('admin.emergency.report.refresh')}
          </Button>
        </div>
      </div>
    </SidePanel>
  );
}
