import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Modal } from '../components/Modal';
import { PageSurface } from '../components/PageLayout';
import { privacyApi, type RetentionPeriods, type RetentionType, type RetentionView } from '../lib/privacy-api';

const KEEP = 'keep';
const GRACE_MS = 7 * 24 * 60 * 60 * 1000;

const toPeriods = (view: RetentionView) =>
  Object.fromEntries(view.types.map((row) => [row.type, row.months])) as RetentionPeriods;

/** F29 — how long each type of data is kept before the nightly clean-up deletes it. */
export function RetentionForm() {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<RetentionView | null>(null);
  const [periods, setPeriods] = useState<RetentionPeriods | null>(null);
  const [failed, setFailed] = useState<'load' | 'save' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const show = (next: RetentionView) => {
    setView(next);
    setPeriods(toPeriods(next));
  };

  const load = useCallback(async () => {
    setFailed(null);
    const res = await privacyApi.retention().catch(() => null);
    if (res?.ok) show(res.body);
    else setFailed('load');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const date = (value: string | number) => new Date(value).toLocaleDateString(i18n.language, { dateStyle: 'medium' });

  const periodLabel = (months: number | null) => {
    if (months === null) return t('admin.retention.keep');
    if (months < 12) return t('admin.retention.months');
    return months === 12 ? t('admin.retention.year') : t('admin.retention.years', { count: months / 12 });
  };

  const changed = view && periods ? view.types.filter((row) => periods[row.type] !== row.months) : [];
  /** Changes after which the clean-up deletes more than it does today. */
  const deletesMore = changed.filter((row) => {
    const next = periods![row.type];
    return row.type !== 'audit' && next !== null && (row.months === null || next < row.months);
  });

  async function save() {
    setConfirming(false);
    setSaving(true);
    setFailed(null);
    const body = Object.fromEntries(changed.map((row) => [row.type, periods![row.type]]));
    const res = await privacyApi.saveRetention(body).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      setFailed('save');
      return;
    }
    show(res.body);
    setSaved(true);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (deletesMore.length > 0) setConfirming(true);
    else void save();
  }

  function note(row: RetentionView['types'][number]) {
    if (row.type === 'audit') return t('admin.retention.note.audit');
    if (periods![row.type] !== row.months) return '';
    if (!row.cleanup_starts_at) return t('admin.retention.note.keep');
    return Date.parse(row.cleanup_starts_at) > Date.now()
      ? t('admin.retention.note.starts', { date: date(row.cleanup_starts_at) })
      : t('admin.retention.note.active');
  }

  function choose(type: RetentionType, value: string) {
    setPeriods((prev) => prev && { ...prev, [type]: value === KEEP ? null : Number(value) });
    setSaved(false);
  }

  return (
    <PageSurface className="p-6">
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-text">{t('admin.retention.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('admin.retention.hint')}</p>
          <p className="text-sm text-muted-foreground">{t('admin.retention.records')}</p>
        </div>
        {failed ? (
          <ErrorState
            message={t(`admin.retention.error.${failed}`)}
            onRetry={failed === 'load' ? () => void load() : undefined}
          />
        ) : null}
        {!view && !failed ? <p className="text-sm text-muted-foreground">{t('admin.retention.loading')}</p> : null}
        {view && periods ? (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              {view.types.map((row) => (
                <div key={row.type} className="flex flex-col gap-2">
                  <FieldSelect
                    label={t(`admin.retention.type.${row.type}`)}
                    value={String(periods[row.type] ?? KEEP)}
                    onChange={(value) => choose(row.type, value)}
                    options={row.options.map((months) => ({
                      value: String(months ?? KEEP),
                      label: periodLabel(months),
                    }))}
                    disabled={saving}
                  />
                  <p className="text-sm text-muted-foreground">{note(row)}</p>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={saving || changed.length === 0}>
                {t('roster.save')}
              </Button>
              <p role="status" className="text-sm text-muted-foreground">
                {saved ? t('admin.retention.saved') : ''}
              </p>
            </div>
            {view.last_cleanup ? (
              <p className="text-sm text-muted-foreground">
                {t('admin.retention.last', { date: date(view.last_cleanup.at), ...view.last_cleanup.deleted })}
              </p>
            ) : null}
          </>
        ) : null}
      </form>
      {confirming ? (
        <Modal title={t('admin.retention.confirm.title')} onClose={() => setConfirming(false)}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p>{t('admin.retention.confirm.body', { date: date(Date.now() + GRACE_MS) })}</p>
            <ul className="list-disc pl-5">
              {deletesMore.map((row) => (
                <li key={row.type}>
                  {t('admin.retention.confirm.item', {
                    type: t(`admin.retention.type.${row.type}`),
                    period: periodLabel(periods![row.type]),
                  })}
                </li>
              ))}
            </ul>
            {deletesMore.some((row) => row.type === 'leave') ? <p>{t('admin.retention.confirm.leave')}</p> : null}
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                {t('admin.retention.cancel')}
              </Button>
              <Button onClick={() => void save()}>{t('admin.retention.confirm.save')}</Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </PageSurface>
  );
}
