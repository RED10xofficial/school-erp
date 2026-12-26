import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DatePickerField } from '../components/DatePickerField';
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
  todayInIndia,
  type AdminFeeDue,
  type OfficeMethod,
} from '../lib/fees-api';
import { apiErrorMessage } from '../lib/roster-api';
import { FeePanelFooter } from './FeePanelFooter';

type Props = { due: AdminFeeDue; onClose: () => void; onSaved: () => Promise<void> };

/** F14, F56 — money that came in at the office, and how it was paid. */
export function FeePaymentPanel({ due, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  /** Null until the office types an amount. */
  const [typed, setAmount] = useState<string | null>(null);
  const [method, setMethod] = useState<OfficeMethod>('cash');
  const [reference, setReference] = useState('');
  const [receivedOn, setReceivedOn] = useState(todayInIndia);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  // One key per open panel: a double-clicked Save records the payment once.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  // Came in on time and only entered late: the server takes the late fee away.
  const onTime = due.late_fee_applied && due.due_date != null && receivedOn !== '' && receivedOn <= due.due_date;
  const left = due.remaining_paise - (onTime ? (due.late_fee_paise ?? 0) : 0);
  const amount = typed ?? String(left / 100);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const paise = parseRupeesToPaise(amount);
    if (paise == null) {
      validation.applyFieldErrors({ amount: t('admin.fees.validation.amount') });
      return;
    }
    if (!receivedOn || receivedOn > todayInIndia()) {
      validation.applyFieldErrors({ receivedOn: t('admin.fees.validation.receivedOn') });
      return;
    }
    if (paise > due.remaining_paise) {
      validation.applyFieldErrors({ amount: t('admin.fees.validation.overpay', { amount: formatInr(left) }) });
      return;
    }
    setSaving(true);
    const res = await feesApi.recordPayment(
      due.id,
      {
        amount_paise: paise,
        method,
        received_on: receivedOn,
        external_ref: (method !== 'cash' && reference.trim()) || undefined,
        note: note.trim() || undefined,
      },
      idempotencyKey,
    );
    setSaving(false);
    if (!res.ok) {
      const owed = (res.body.error as { remaining_paise?: number } | undefined)?.remaining_paise;
      if (res.body.error?.code === 'OVERPAY' && owed != null) {
        validation.applyFieldErrors({ amount: t('admin.fees.validation.overpay', { amount: formatInr(owed) }) });
      } else validation.setFormError(apiErrorMessage(res.body, t('admin.fees.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={t('admin.fees.action.payment')}
      onClose={onClose}
      footer={<FeePanelFooter onClose={onClose} formId="fee-payment-form" saving={saving} />}
    >
      <form id="fee-payment-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-text-muted">
          {t('admin.fees.cash.context', {
            name: due.student_name,
            title: due.title,
            amount: formatInr(left),
          })}
        </p>
        <Input
          label={t('admin.fees.field.amountReceived')}
          value={amount}
          inputMode="decimal"
          onChange={(e) => setAmount(e.target.value)}
          error={validation.fieldError('amount')}
          required
        />
        <FieldSelect
          label={t('admin.fees.field.method')}
          value={method}
          onChange={(value) => setMethod(value as OfficeMethod)}
        >
          {OFFICE_METHODS.map((m) => (
            <FieldSelectItem key={m} value={m}>
              {t(`admin.fees.method.${m}`)}
            </FieldSelectItem>
          ))}
        </FieldSelect>
        {method === 'cash' ? null : (
          <Input
            label={t('admin.fees.field.reference')}
            hint={t(`admin.fees.field.referenceHint.${method}`)}
            value={reference}
            maxLength={60}
            onChange={(e) => setReference(e.target.value)}
          />
        )}
        <DatePickerField
          label={t('admin.fees.field.receivedOn')}
          hint={due.late_fee_applied ? t('admin.fees.field.receivedOnHint') : undefined}
          value={receivedOn}
          onChange={setReceivedOn}
          error={validation.fieldError('receivedOn')}
        />
        <Input
          label={t('admin.fees.field.note')}
          hint={t('admin.fees.field.officeOnly')}
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </SidePanel>
  );
}
