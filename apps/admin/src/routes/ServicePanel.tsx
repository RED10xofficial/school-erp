import { FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { apiErrorMessage, rosterApi, type ClassWithDivisions } from '../lib/roster-api';
import {
  servicesApi,
  type ServiceAudience,
  type ServiceOffer,
  type ServiceStatus,
} from '../lib/services-api';
import { parseRupeesToPaise } from '../lib/fees-api';
import { ServiceAudienceFields } from './ServiceAudienceFields';

type ServicePanelProps = {
  offer?: ServiceOffer;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
};

export function ServicePanel({ offer, onClose, onSaved, onError }: ServicePanelProps) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const isEdit = offer !== undefined;
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [title, setTitle] = useState(offer?.title ?? '');
  const [description, setDescription] = useState(offer?.description ?? '');
  const [capacity, setCapacity] = useState(String(offer?.capacity ?? 10));
  const [status, setStatus] = useState<ServiceStatus>(offer?.status ?? 'open');
  const [audience, setAudience] = useState<ServiceAudience>(offer?.audience ?? 'school');
  const [classIds, setClassIds] = useState<string[]>(offer?.class_ids ?? []);
  const [fee, setFee] = useState(offer?.fee_amount_paise ? String(offer.fee_amount_paise / 100) : '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void rosterApi.listClasses().then((res) => {
      if (res.ok) setClasses(res.body.items);
    });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const capacityNum = Number.parseInt(capacity, 10);
    const fields = [
      { key: 'title', value: title, message: t('form.validation.required') },
      {
        key: 'capacity',
        value: capacity,
        message: t('admin.services.validation.capacity'),
        test: (v: string) => Number.isInteger(Number.parseInt(v, 10)) && Number.parseInt(v, 10) >= 1,
      },
    ];
    if (audience === 'classes') {
      fields.push({
        key: 'classIds',
        value: classIds.join(','),
        message: t('admin.services.validation.classIds'),
        test: () => classIds.length > 0,
      });
    }
    fields.push({
      key: 'fee',
      value: fee,
      message: t('admin.fees.validation.amount'),
      test: (v: string) => v.trim() === '' || parseRupeesToPaise(v) != null,
    });
    if (!validation.validateFields(fields)) return;

    setSaving(true);
    const payload = {
      title: title.trim(),
      description: description.trim() ? description.trim() : null,
      capacity: capacityNum,
      status,
      audience,
      class_ids: audience === 'classes' ? classIds : [],
      fee_amount_paise: fee.trim() ? parseRupeesToPaise(fee) : null,
    };
    const res = isEdit
      ? await servicesApi.update(offer.id, payload)
      : await servicesApi.create(payload);
    setSaving(false);
    if (!res.ok) {
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      validation.setFormError(message);
      onError(message);
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={isEdit ? t('admin.services.edit') : t('admin.services.add')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="service-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="service-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          label={t('admin.services.field.title')}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (validation.isInvalid('title')) validation.clearField('title');
            if (validation.formError) validation.clearFormError();
          }}
          error={validation.fieldError('title')}
          highlighted={validation.isHighlighted('title')}
          shakeKey={validation.shakeKey('title')}
          required
        />
        <label className="grid gap-1 text-sm">
          <span>{t('admin.services.field.description')}</span>
          <textarea
            className="min-h-20 rounded-md border border-input bg-background px-3 py-2"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <ServiceAudienceFields
          audience={audience}
          classIds={classIds}
          classes={classes}
          onAudienceChange={(value) => {
            setAudience(value);
            if (value === 'school') setClassIds([]);
            if (validation.isInvalid('classIds')) validation.clearField('classIds');
          }}
          onClassIdsChange={(ids) => {
            setClassIds(ids);
            if (validation.isInvalid('classIds')) validation.clearField('classIds');
          }}
          classIdsError={validation.fieldError('classIds')}
        />
        <Input
          label={t('admin.services.field.capacity')}
          type="number"
          min={1}
          value={capacity}
          onChange={(e) => {
            setCapacity(e.target.value);
            if (validation.isInvalid('capacity')) validation.clearField('capacity');
            if (validation.formError) validation.clearFormError();
          }}
          error={validation.fieldError('capacity')}
          highlighted={validation.isHighlighted('capacity')}
          shakeKey={validation.shakeKey('capacity')}
          required
        />
        <Input
          label={t('admin.services.field.fee')}
          hint={t('admin.services.field.feeHint')}
          value={fee}
          inputMode="decimal"
          placeholder={t('admin.services.field.feeFree')}
          onChange={(e) => {
            setFee(e.target.value);
            if (validation.isInvalid('fee')) validation.clearField('fee');
          }}
          error={validation.fieldError('fee')}
          highlighted={validation.isHighlighted('fee')}
          shakeKey={validation.shakeKey('fee')}
        />
        <FieldSelect
          label={t('admin.services.field.status')}
          value={status}
          onChange={(value) => setStatus(value as ServiceStatus)}
          options={[
            { value: 'open', label: t('admin.services.status.open') },
            { value: 'closed', label: t('admin.services.status.closed') },
          ]}
        />
      </form>
    </SidePanel>
  );
}
