import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel } from '../components/SidePanel';
import { useValidatedForm } from '../hooks/useValidatedForm';
import {
  CONCESSION_KINDS,
  feesApi,
  formatInr,
  parseRupeesToPaise,
  type AdminFeeDue,
  type ConcessionKind,
} from '../lib/fees-api';
import { apiErrorMessage } from '../lib/roster-api';
import { FeePanelFooter } from './FeePanelFooter';

type Props = { due: AdminFeeDue; onClose: () => void; onSaved: () => Promise<void> };

/** F56 — lowers what a family owes, with a reason. */
export function FeeConcessionPanel({ due, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<ConcessionKind | ''>('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const paise = parseRupeesToPaise(amount);
    const errors: Record<string, string> = {};
    if (paise == null) errors.amount = t('admin.fees.validation.amount');
    else if (paise > due.remaining_paise) {
      errors.amount = t('admin.fees.validation.concessionTooMuch', { amount: formatInr(due.remaining_paise) });
    }
    if (!kind) errors.kind = t('form.validation.required');
    if (kind === 'other' && !note.trim()) errors.note = t('form.validation.required');
    if (Object.keys(errors).length > 0 || paise == null || !kind) {
      validation.applyFieldErrors(errors);
      return;
    }
    setSaving(true);
    const res = await feesApi.addConcession(due.id, { amount_paise: paise, kind, note: note.trim() }, idempotencyKey);
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.fees.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={t('admin.fees.action.concession')}
      onClose={onClose}
      footer={<FeePanelFooter onClose={onClose} formId="fee-concession-form" saving={saving} />}
    >
      <form id="fee-concession-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-text-muted">
          {t('admin.fees.cash.context', {
            name: due.student_name,
            title: due.title,
            amount: formatInr(due.remaining_paise),
          })}
        </p>
        <Input
          label={t('admin.fees.field.concessionAmount')}
          value={amount}
          inputMode="decimal"
          onChange={(e) => setAmount(e.target.value)}
          error={validation.fieldError('amount')}
          required
        />
        <FieldSelect
          label={t('admin.fees.field.concessionKind')}
          value={kind}
          onChange={(value) => setKind(value as ConcessionKind)}
          error={validation.fieldError('kind')}
        >
          {CONCESSION_KINDS.map((k) => (
            <FieldSelectItem key={k} value={k}>
              {t(`admin.fees.concession.${k}`)}
            </FieldSelectItem>
          ))}
        </FieldSelect>
        <Input
          label={t(kind === 'other' ? 'admin.fees.field.noteRequired' : 'admin.fees.field.note')}
          hint={t('admin.fees.field.officeOnly')}
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
          error={validation.fieldError('note')}
          required={kind === 'other'}
        />
      </form>
    </SidePanel>
  );
}
