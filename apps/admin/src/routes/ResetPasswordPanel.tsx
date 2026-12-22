import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { GeneratedPasswordField } from '../components/GeneratedPasswordField';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { apiErrorMessage, rosterApi } from '../lib/roster-api';

type ResetPasswordPanelProps = {
  account: { id: string; name: string; kind: 'teacher' | 'parent' };
  onClose: () => void;
};

export function ResetPasswordPanel({ account, onClose }: ResetPasswordPanelProps) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const formId = 'reset-password-form';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (
      !validation.validateFields([
        { key: 'password', value: password, message: t('auth.validation.passwordRequired') },
      ])
    ) {
      return;
    }
    setSaving(true);
    const res =
      account.kind === 'teacher'
        ? await rosterApi.resetTeacherPassword(account.id, password)
        : await rosterApi.resetLinkedContactPassword(account.id, password);
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    setPassword('');
    setDone(true);
  }

  return (
    <SidePanel
      title={t('roster.resetPassword.title', { name: account.name })}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          {done ? (
            <Button type="button" onClick={onClose}>
              {t('roster.resetPassword.close')}
            </Button>
          ) : (
            <>
              <Button variant="ghost" type="button" onClick={onClose}>
                {t('roster.cancel')}
              </Button>
              <Button type="submit" form={formId} disabled={saving}>
                {t('roster.resetPassword.submit')}
              </Button>
            </>
          )}
        </SidePanelFooter>
      }
    >
      {done ? (
        <p className="text-sm text-text" role="status">
          {t('roster.resetPassword.done', { name: account.name })}
        </p>
      ) : (
        <form id={formId} className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
          {validation.formError ? <ErrorState message={validation.formError} /> : null}
          <p className="text-sm text-muted-foreground">{t('roster.resetPassword.hint', { name: account.name })}</p>
          <GeneratedPasswordField
            label={t('roster.contacts.password')}
            placeholder={t('roster.contacts.placeholderPassword')}
            value={password}
            onChange={(next) => {
              setPassword(next);
              if (validation.isInvalid('password')) validation.clearField('password');
              if (validation.formError) validation.clearFormError();
            }}
            error={validation.fieldError('password')}
            highlighted={validation.isHighlighted('password')}
            shakeKey={validation.shakeKey('password')}
            required
          />
        </form>
      )}
    </SidePanel>
  );
}
