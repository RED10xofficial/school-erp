import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { LEAVE_TYPES, staffLeaveApi, type Allowances, type StaffLeaveType } from '../lib/staff-leave-api';

const isValid = (value: string) => value.trim() === '' || (/^\d{1,3}$/.test(value.trim()) && Number(value) <= 366);

/** F40 — how many days of each kind a teacher may take in one school year. Empty: no limit. */
export function AllowancesPanel({
  allowances,
  onClose,
  onSaved,
}: {
  allowances: Allowances;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState(
    () => Object.fromEntries(LEAVE_TYPES.map((type) => [type, String(allowances[type] ?? '')])) as Record<StaffLeaveType, string>,
  );
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!LEAVE_TYPES.every((type) => isValid(values[type]))) return;
    setSaving(true);
    const number = (type: StaffLeaveType) => (values[type].trim() === '' ? null : Number(values[type]));
    const res = await staffLeaveApi.saveAllowances({
      casual: number('casual'),
      sick: number('sick'),
      other: number('other'),
    });
    setSaving(false);
    setFailed(!res.ok);
    if (res.ok) onSaved();
  }

  return (
    <SidePanel
      title={t('admin.staffLeave.allowances')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {failed ? <ErrorState message={t('admin.staffLeave.error.save')} /> : null}
          <SidePanelFooter>
            <Button variant="ghost" onClick={onClose}>
              {t('roster.cancel')}
            </Button>
            <Button disabled={saving} onClick={() => void save()}>
              {t('roster.save')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-sm text-muted-foreground">{t('admin.staffLeave.allowancesHint')}</p>
        {LEAVE_TYPES.map((type) => (
          <Input
            key={type}
            id={`allowance-${type}`}
            label={t(`staffLeave.type.${type}`)}
            inputMode="numeric"
            placeholder={t('admin.staffLeave.noLimit')}
            value={values[type]}
            error={isValid(values[type]) ? null : t('admin.staffLeave.error.number')}
            onChange={(e) => setValues((prev) => ({ ...prev, [type]: e.target.value }))}
          />
        ))}
      </div>
    </SidePanel>
  );
}
