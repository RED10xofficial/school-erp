import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel } from '../components/SidePanel';
import { useValidatedForm } from '../hooks/useValidatedForm';
import {
  feesApi,
  formatInr,
  OFFICE_METHODS,
  parseRupeesToPaise,
  type AdminFeeDue,
  type FeePayment,
  type OfficeMethod,
} from '../lib/fees-api';
import { apiErrorMessage } from '../lib/roster-api';
import { FeePanelFooter } from './FeePanelFooter';

type Kind = 'refund' | 'correction';
type Props = { due: AdminFeeDue; payment: FeePayment; onClose: () => void; onSaved: () => Promise<void> };

/** F56 — money given back, or an entry that was wrong. The payment itself stays in the list. */
export function FeeReturnPanel({ due, payment, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const left = payment.returns.reduce((sum, r) => sum - r.amount_paise, payment.amount_paise);
  // Money that came online, or was partly given back, did come in.
  const canCorrect = payment.method !== 'online' && payment.returns.length === 0;
  const [kind, setKind] = useState<Kind>('refund');
  // Empty on purpose: giving everything back should be typed, not left as it was.
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<OfficeMethod>(payment.method === 'online' ? 'bank' : payment.method);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const paise = kind === 'correction' ? left : parseRupeesToPaise(amount);
    const errors: Record<string, string> = {};
    if (paise == null) errors.amount = t('admin.fees.validation.amount');
    else if (paise > left) errors.amount = t('admin.fees.validation.refundTooMuch', { amount: formatInr(left) });
    if (!reason.trim()) errors.reason = t('form.validation.required');
    if (Object.keys(errors).length > 0 || paise == null) {
      validation.applyFieldErrors(errors);
      return;
    }
    setSaving(true);
    const res = await feesApi.returnPayment(
      payment.id,
      kind === 'refund'
        ? { kind, amount_paise: paise, method, reason: reason.trim() }
        : { kind, reason: reason.trim() },
      idempotencyKey,
    );
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.fees.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={t('admin.fees.return.title')}
      onClose={onClose}
      footer={<FeePanelFooter onClose={onClose} formId="fee-return-form" saving={saving} />}
    >
      <form id="fee-return-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-text-muted">
          {[due.student_name, due.title, payment.receipt_no, formatInr(payment.amount_paise)].filter(Boolean).join(' · ')}
        </p>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium text-text">{t('admin.fees.return.what')}</legend>
          {(canCorrect ? (['refund', 'correction'] as const) : (['refund'] as const)).map((k) => (
            <label key={k} className="flex cursor-pointer items-start gap-3 rounded-md border border-border px-3 py-3 text-sm">
              <input
                type="radio"
                name="return-kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                <span className="block font-medium text-text">{t(`admin.fees.return.${k}`)}</span>
                <span className="block text-text-muted">{t(`admin.fees.return.${k}Hint`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {kind === 'refund' ? (
          <>
            <Input
              label={t('admin.fees.field.refundAmount')}
              value={amount}
              inputMode="decimal"
              hint={t('admin.fees.field.refundAmountHint', { amount: formatInr(left) })}
              onChange={(e) => setAmount(e.target.value)}
              error={validation.fieldError('amount')}
              required
            />
            <FieldSelect
              label={t('admin.fees.field.refundMethod')}
              value={method}
              onChange={(value) => setMethod(value as OfficeMethod)}
            >
              {OFFICE_METHODS.map((m) => (
                <FieldSelectItem key={m} value={m}>
                  {t(`admin.fees.method.${m}`)}
                </FieldSelectItem>
              ))}
            </FieldSelect>
          </>
        ) : null}
        <Input
          label={t('admin.fees.field.returnReason')}
          hint={t('admin.fees.field.familySees')}
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          error={validation.fieldError('reason')}
          required
        />
        <p className="text-sm text-text-muted">{t('admin.fees.return.stays')}</p>
      </form>
    </SidePanel>
  );
}
