import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { DataTable, PageHeader, PageLayout, PageSurface, TableHead, TableHeadCell } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import {
  dayLabel,
  feesApi,
  formatInr,
  todayInIndia,
  type Collection,
  type CollectionTotals,
  type PaymentMethod,
} from '../lib/fees-api';

const METHODS: PaymentMethod[] = ['cash', 'upi', 'cheque', 'bank', 'online'];
/** The same limit as the server. */
const MAX_DAYS = 92;

/** F56 — what came in at the school each day, and the file for the accountant. */
export function FeesCollectionPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t, i18n } = useTranslation();
  const [from, setFrom] = useState(todayInIndia);
  const [to, setTo] = useState(todayInIndia);
  const [report, setReport] = useState<Collection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const valid =
    Boolean(from && to) && from <= to && to <= todayInIndia() && (Date.parse(to) - Date.parse(from)) / 86_400_000 < MAX_DAYS;

  const load = useCallback(async () => {
    setError(null);
    const res = await feesApi.collection(from, to);
    if (res.ok) setReport(res.body);
    else setError(t('admin.fees.collection.error'));
  }, [from, to, t]);

  useEffect(() => {
    setReport(null);
    if (valid) void load();
  }, [load, valid]);

  async function download() {
    setDownloading(true);
    setError(null);
    if (!(await feesApi.downloadCollection(from, to, i18n.language))) setError(t('admin.fees.collection.error'));
    setDownloading(false);
  }

  const thisMonth = () => {
    setFrom(`${todayInIndia().slice(0, 8)}01`);
    setTo(todayInIndia());
  };

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <Link to="/admin/fees" className="inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          {t('admin.fees.title')}
        </Link>
        <PageHeader
          title={t('admin.fees.collection.title')}
          subtitle={t('admin.fees.collection.subtitle')}
          action={
            <Button onClick={() => void download()} disabled={!report || report.days.length === 0 || downloading}>
              <Download className="size-4" aria-hidden />
              {t('admin.fees.collection.download')}
            </Button>
          }
        />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <DatePickerField label={t('admin.fees.collection.from')} value={from} onChange={setFrom} className="sm:w-60" />
          <DatePickerField label={t('admin.fees.collection.to')} value={to} onChange={setTo} className="sm:w-60" />
          <Button variant="secondary" onClick={thisMonth}>
            {t('admin.fees.collection.thisMonth')}
          </Button>
        </div>
        {valid ? null : <ErrorState message={t('admin.fees.collection.badDates', { count: MAX_DAYS })} />}
        {error ? <ErrorState message={error} onRetry={load} /> : null}
        {valid && !report && !error ? <p className="text-sm text-text-muted">{t('admin.fees.loading')}</p> : null}
        {report ? (
          <>
            <Totals totals={report.totals} />
            {report.days.length === 0 ? (
              <PageSurface className="px-4 py-6 text-center text-sm text-text-muted">{t('admin.fees.collection.empty')}</PageSurface>
            ) : null}
            {[...report.days].reverse().map((d) => (
              <DayTable key={d.day} day={d} />
            ))}
          </>
        ) : null}
      </PageLayout>
    </AppShell>
  );
}

function Totals({ totals }: { totals: CollectionTotals }) {
  const { t } = useTranslation();
  const out = [
    ['received', totals.received_paise],
    ['corrected', totals.corrected_paise],
    ['refunded', totals.refunded_paise],
  ] as const;
  return (
    <PageSurface className="space-y-3 px-4 py-4">
      <div>
        <div className="text-sm text-text-muted">{t('admin.fees.collection.net')}</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums text-text">{formatInr(totals.net_paise)}</div>
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
        {METHODS.filter((m) => totals.by_method[m] !== 0).map((m) => (
          <div key={m}>
            <dt className="text-text-muted">{t(`admin.fees.method.${m}`)}</dt>
            <dd className="font-medium tabular-nums text-text">{formatInr(totals.by_method[m])}</dd>
          </div>
        ))}
      </dl>
      {totals.corrected_paise + totals.refunded_paise > 0 ? (
        <dl className="flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-3 text-sm">
          {out.map(([name, paise]) => (
            <div key={name}>
              <dt className="text-text-muted">{t(`admin.fees.collection.${name}`)}</dt>
              <dd className="tabular-nums text-text">{formatInr(paise)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </PageSurface>
  );
}

function DayTable({ day }: { day: Collection['days'][number] }) {
  const { t, i18n } = useTranslation();
  return (
    <section className="space-y-2">
      <h2 className="flex justify-between gap-4 text-base font-semibold text-text">
        <span>{dayLabel(day.day, i18n.language)}</span>
        <span className="tabular-nums">{formatInr(day.totals.net_paise)}</span>
      </h2>
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.fees.collection.receipt')}</TableHeadCell>
            <TableHeadCell>{t('admin.fees.col.student')}</TableHeadCell>
            <TableHeadCell>{t('admin.fees.col.title')}</TableHeadCell>
            <TableHeadCell>{t('admin.fees.field.method')}</TableHeadCell>
            <TableHeadCell className="text-right">{t('admin.fees.collection.amount')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {day.entries.map((e) => (
            <tr key={`${e.payment_id}-${e.kind}-${e.at}`}>
              <td className="px-4 py-3 text-text">
                {e.receipt_no}
                {e.kind === 'payment' ? null : (
                  <div className="text-sm text-error">{t(`admin.fees.collection.kind.${e.kind}`)}</div>
                )}
              </td>
              <td className="px-4 py-3">
                <div className="text-text">{e.student_name}</div>
                <div className="text-sm text-text-muted">{e.admission_no}</div>
              </td>
              <td className="px-4 py-3 text-text">{e.title}</td>
              <td className="px-4 py-3">
                <div className="text-text">{t(`admin.fees.method.${e.method}`)}</div>
                {e.note ? <div className="break-words text-sm text-text-muted">{e.note}</div> : null}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-text">
                {e.kind === 'payment' ? '' : '−'}
                {formatInr(e.amount_paise)}
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </section>
  );
}
