import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { apiErrorMessage, rosterApi, type LinkedContact } from '../lib/roster-api';

type ReassignPrimaryPanelProps = {
  studentId: string;
  contacts: LinkedContact[];
  onClose: () => void;
  onDone: () => Promise<void>;
};

export function ReassignPrimaryPanel({
  studentId,
  contacts,
  onClose,
  onDone,
}: ReassignPrimaryPanelProps) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [contactId, setContactId] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (
      !validation.validateFields([
        { key: 'contactId', value: contactId, message: t('form.validation.required') },
      ])
    ) {
      return;
    }
    if (!window.confirm(t('roster.students.confirmReassign'))) return;
    const res = await rosterApi.reassignPrimary(studentId, contactId);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onDone();
  }

  return (
    <SidePanel
      title={t('roster.students.reassign')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="student-reassign-form">
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="student-reassign-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-muted-foreground">{t('roster.students.reassignHint')}</p>
        <FieldSelect
          label={t('roster.students.contact')}
          value={contactId}
          onChange={(v) => {
            setContactId(v);
            if (validation.isInvalid('contactId')) validation.clearField('contactId');
            if (validation.formError) validation.clearFormError();
          }}
          error={validation.fieldError('contactId')}
          highlighted={validation.isHighlighted('contactId')}
          shakeKey={validation.shakeKey('contactId')}
        >
          {contacts.map((c) => (
            <FieldSelectItem key={c.id} value={c.id}>
              {c.display_name}
            </FieldSelectItem>
          ))}
        </FieldSelect>
      </form>
    </SidePanel>
  );
}
