import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { reportCardsApi, type ReportSettings } from '../lib/exam-plans-api';

/** F37 — what is printed at the top of a report card, and whose account approves. */
export function ReportSettingsPanel({
  settings,
  onClose,
  onSaved,
}: {
  settings: ReportSettings;
  onClose: () => void;
  onSaved: (settings: ReportSettings) => void;
}) {
  const { t } = useTranslation();
  const [schoolName, setSchoolName] = useState(settings.school_name);
  const [address, setAddress] = useState(settings.address);
  const [principal, setPrincipal] = useState(settings.principal_user_id ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the principal can pass the role on.
  const locked = settings.principal_user_id !== null && !settings.is_principal;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const res = await reportCardsApi.saveSettings({
      school_name: schoolName.trim(),
      address: address.trim(),
      principal_user_id: principal || null,
    });
    setSaving(false);
    if (res.ok) return onSaved(res.body);
    setError(res.body.error?.code === 'NOT_PRINCIPAL' ? 'NOT_PRINCIPAL' : 'save');
  }

  return (
    <SidePanel
      title={t('admin.reportCards.settings')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={t(`admin.reportCards.error.${error}`)} /> : null}
          <SidePanelFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('roster.cancel')}
            </Button>
            <Button type="submit" form="report-settings-form" disabled={saving}>
              {t('roster.save')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <form
        id="report-settings-form"
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <Input
          label={t('admin.reportCards.schoolName')}
          hint={t('admin.reportCards.schoolNameHint')}
          value={schoolName}
          maxLength={120}
          onChange={(e) => setSchoolName(e.target.value)}
        />
        <Input
          label={t('admin.reportCards.address')}
          value={address}
          maxLength={200}
          onChange={(e) => setAddress(e.target.value)}
        />
        <div className="flex flex-col gap-2">
          <FieldSelect
            label={t('admin.reportCards.principal')}
            value={principal}
            onChange={setPrincipal}
            required={false}
            placeholder={t('admin.reportCards.principalNone')}
            options={settings.accounts.map((a) => ({ value: a.user_id, label: `${a.name} (${a.email})` }))}
            disabled={locked}
          />
          <p className="text-sm text-muted-foreground">
            {t(locked ? 'admin.reportCards.principalLocked' : 'admin.reportCards.principalHint')}
          </p>
        </div>
      </form>
    </SidePanel>
  );
}
