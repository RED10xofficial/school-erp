import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PageSurface } from '../components/PageLayout';
import { emergencyApi, type QuietHours } from '../lib/emergency-api';

/** F45 — when ordinary phone alerts wait. */
export function QuietHoursForm() {
  const { t } = useTranslation();
  const [hours, setHours] = useState<QuietHours | null>(null);
  const [failed, setFailed] = useState<'load' | 'save' | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setFailed(null);
    const res = await emergencyApi.quietHours();
    if (res.ok) setHours(res.body);
    else setFailed('load');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const change = (patch: Partial<QuietHours>) => {
    setHours((prev) => prev && { ...prev, ...patch });
    setSaved(false);
  };
  const fromOk = !hours || hours.from >= '12:00';
  const toOk = !hours || (hours.to !== '' && hours.to < '12:00');

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!hours) return;
    setSaving(true);
    setFailed(null);
    const res = await emergencyApi.saveQuietHours(hours);
    setSaving(false);
    setSaved(res.ok);
    if (!res.ok) setFailed('save');
  }

  return (
    <PageSurface className="p-6">
      <form className="flex flex-col gap-4" onSubmit={(event) => void save(event)}>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-text">{t('admin.quiet.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('admin.quiet.hint')}</p>
          <p className="text-sm text-muted-foreground">{t('admin.quiet.never')}</p>
        </div>
        {failed ? (
          <ErrorState
            message={t(`admin.quiet.error.${failed}`)}
            onRetry={failed === 'load' ? () => void load() : undefined}
          />
        ) : null}
        {hours ? (
          <>
            <label className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                className="size-4 rounded border-border"
                checked={hours.enabled}
                onChange={(event) => change({ enabled: event.target.checked })}
              />
              {t('admin.quiet.enabled')}
            </label>
            <div className="grid max-w-md gap-4 sm:grid-cols-2">
              <Input
                id="quiet-from"
                type="time"
                label={t('admin.quiet.from')}
                value={hours.from}
                onChange={(event) => change({ from: event.target.value })}
                error={fromOk ? null : t('admin.quiet.error.from')}
                disabled={!hours.enabled}
              />
              <Input
                id="quiet-to"
                type="time"
                label={t('admin.quiet.to')}
                value={hours.to}
                onChange={(event) => change({ to: event.target.value })}
                error={toOk ? null : t('admin.quiet.error.to')}
                disabled={!hours.enabled}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                className="size-4 rounded border-border"
                checked={hours.rest_days}
                onChange={(event) => change({ rest_days: event.target.checked })}
                disabled={!hours.enabled}
              />
              {t('admin.quiet.restDays')}
            </label>
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={saving || !fromOk || !toOk}>
                {t('roster.save')}
              </Button>
              <p role="status" className="text-sm text-muted-foreground">
                {saved ? t('admin.quiet.saved') : ''}
              </p>
            </div>
          </>
        ) : null}
      </form>
    </PageSurface>
  );
}
