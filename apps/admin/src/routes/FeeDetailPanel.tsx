import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Printer, Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel } from '../components/SidePanel';
import {
  dayLabel,
  feesApi,
  formatInr,
  type AdminFeeDue,
  type AdminFeeDueDetail,
  type FeeConcession,
  type FeePayment,
} from '../lib/fees-api';
import { printHtml } from '../lib/print-html';
import { apiErrorMessage } from '../lib/roster-api';

type Props = {
  due: AdminFeeDue;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onReturn: (payment: FeePayment) => void;
};

/** One fee: what is owed, every payment with its receipt, fines and reductions. */
export function FeeDetailPanel({ due, onClose, onChanged, onReturn }: Props) {
  const { t } = useTranslation();
  const [detail, setDetail] = useState<AdminFeeDueDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await feesApi.get(due.id);
    if (res.ok) setDetail(res.body);
    else setError(t('admin.fees.error.load'));
  }, [due.id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function takeBack(row: FeeConcession, reason: string) {
    setError(null);
    const res = await feesApi.removeConcession(due.id, row.id, reason);
    if (!res.ok) setError(apiErrorMessage(res.body, t('admin.fees.error.save')));
    await Promise.all([load(), onChanged()]);
  }

  return (
    <SidePanel title={`${due.student_name} — ${due.title}`} onClose={onClose}>
      {error ? <ErrorState message={error} /> : null}
      {!detail && !error ? <p className="text-sm text-text-muted">{t('admin.fees.loading')}</p> : null}
      {detail ? (
        <div className="space-y-6">
          <Sums due={detail.due} />
          <section>
            <h3 className="mb-2 text-sm font-semibold text-text">{t('admin.fees.detail.payments')}</h3>
            {detail.payments.length === 0 ? (
              <p className="text-sm text-text-muted">{t('admin.fees.detail.noPayments')}</p>
            ) : (
              <ul className="space-y-2">
                {detail.payments.map((p) => (
                  <PaymentRow key={p.id} payment={p} onReturn={() => onReturn(p)} onError={setError} />
                ))}
              </ul>
            )}
          </section>
          {detail.concessions.length > 0 ? (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-text">{t('admin.fees.detail.concessions')}</h3>
              <ul className="space-y-2">
                {detail.concessions.map((c) => (
                  <ConcessionRow
                    key={c.id}
                    row={c}
                    onTakeBack={detail.due.status === 'cancelled' ? undefined : (reason) => takeBack(c, reason)}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {detail.fines.length > 0 ? (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-text">{t('admin.fees.detail.fines')}</h3>
              <ul className="space-y-2 text-sm">
                {detail.fines.map((f) => (
                  <li key={f.id} className="flex justify-between gap-2">
                    <span className="text-text">
                      {f.late_fee ? t('admin.fees.detail.lateFee') : (f.reason ?? t('admin.fees.detail.fine'))}
                    </span>
                    <span className="text-text">{formatInr(f.amount_paise)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </SidePanel>
  );
}

function Sums({ due }: { due: AdminFeeDueDetail['due'] }) {
  const { t } = useTranslation();
  const rows: [string, string][] = [
    [t('admin.fees.col.total'), formatInr(due.total_paise)],
    [t('admin.fees.col.paid'), formatInr(due.amount_paid_paise)],
    ...(due.refunded_paise > 0 ? [[t('admin.fees.detail.refunded'), formatInr(due.refunded_paise)] as [string, string]] : []),
    [t('admin.fees.col.remaining'), formatInr(due.remaining_paise)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-text-muted">{name}</dt>
          <dd className="text-right text-text last:font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type ConcessionRowProps = { row: FeeConcession; onTakeBack?: (reason: string) => Promise<void> };

function ConcessionRow({ row, onTakeBack }: ConcessionRowProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason.trim() || !onTakeBack) return;
    setSaving(true);
    await onTakeBack(reason.trim());
    setSaving(false);
    setOpen(false);
  }

  return (
    <li className="rounded-md border border-border px-3 py-2 text-sm">
      <div className="flex justify-between gap-2">
        <span className="font-medium text-text">{t(`admin.fees.concession.${row.kind}`)}</span>
        <span className={row.removed ? 'text-text-muted line-through' : 'text-text'}>−{formatInr(row.amount_paise)}</span>
      </div>
      {row.note ? <div className="break-words text-text-muted">{row.note}</div> : null}
      {row.removed ? (
        <div className="break-words text-text-muted">{t('admin.fees.concession.takenBack', { reason: row.removed.reason })}</div>
      ) : null}
      {!row.removed && onTakeBack && !open ? (
        <Button variant="ghost" size="sm" className="mt-1" onClick={() => setOpen(true)}>
          <Undo2 className="size-4" aria-hidden />
          {t('admin.fees.concession.takeBack')}
        </Button>
      ) : null}
      {!row.removed && open ? (
        <form onSubmit={(e) => void submit(e)} className="mt-3 space-y-3">
          <Input
            id={`take-back-${row.id}`}
            label={t('admin.fees.concession.takeBackReason')}
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <Button type="submit" size="sm" disabled={saving || !reason.trim()}>
            {t('admin.fees.concession.takeBack')}
          </Button>
        </form>
      ) : null}
    </li>
  );
}

type PaymentRowProps = { payment: FeePayment; onReturn: () => void; onError: (message: string | null) => void };

function PaymentRow({ payment: p, onReturn, onError }: PaymentRowProps) {
  const { t, i18n } = useTranslation();
  const [printing, setPrinting] = useState(false);
  const corrected = p.returns.some((r) => r.kind === 'correction');
  const left = p.returns.reduce((sum, r) => sum - r.amount_paise, p.amount_paise);
  const day = (iso: string) => dayLabel(iso, i18n.language);

  async function print() {
    setPrinting(true);
    onError(null);
    const res = await feesApi.receipt(p.id, i18n.language);
    setPrinting(false);
    if (res.ok) printHtml(res.body.html);
    else onError(t('admin.fees.error.receipt'));
  }

  return (
    <li className="rounded-md border border-border px-3 py-2 text-sm">
      <div className="flex justify-between gap-2">
        <span className={corrected ? 'text-text-muted line-through' : 'font-medium text-text'}>{formatInr(p.amount_paise)}</span>
        <Badge tone={corrected ? 'error' : 'default'}>
          {corrected ? t('admin.fees.return.cancelled') : t(`admin.fees.method.${p.method}`)}
        </Badge>
      </div>
      <div className="text-text-muted">{[p.receipt_no, day(p.received_on)].filter(Boolean).join(' · ')}</div>
      {p.external_ref ? <div className="break-words text-text-muted">{p.external_ref}</div> : null}
      {p.note ? <div className="break-words text-text">{p.note}</div> : null}
      {p.returns.map((r) => (
        <div key={r.id} className="mt-1 break-words text-text">
          {t(`admin.fees.return.${r.kind}Row`, { amount: formatInr(r.amount_paise), date: day(r.on), reason: r.reason })}
        </div>
      ))}
      <div className="mt-1 flex flex-wrap gap-1">
        <Button variant="ghost" size="sm" disabled={printing} onClick={() => void print()}>
          <Printer className="size-4" aria-hidden />
          {t('admin.fees.receipt.print')}
        </Button>
        {left > 0 ? (
          <Button variant="ghost" size="sm" onClick={onReturn}>
            <Undo2 className="size-4" aria-hidden />
            {t('admin.fees.return.title')}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
