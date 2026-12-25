import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { LEAVE_TYPES, saveError, staffLeaveApi, type StaffLeaveType } from '../lib/staff-leave-api';

/** F40 — for a teacher who called the office, for example ill in the morning. Approved at once. */
export function StaffLeaveFormPanel({
  teachers,
  today,
  onClose,
  onSaved,
}: {
  teachers: { id: string; name: string }[];
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [teacherId, setTeacherId] = useState('');
  const [type, setType] = useState<StaffLeaveType>('sick');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [reason, setReason] = useState('');
  const [noTeacher, setNoTeacher] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setNoTeacher(!teacherId);
    if (!teacherId) return;
    setSaving(true);
    setError(null);
    const res = await staffLeaveApi.record({ teacher_id: teacherId, type, start, end, reason: reason.trim() });
    setSaving(false);
    if (res.ok) return onSaved();
    setError(t(saveError(res.body.error?.code)));
  }

  return (
    <SidePanel
      title={t('admin.staffLeave.add')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={error} /> : null}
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
        <FieldSelect
          label={t('admin.staffLeave.teacher')}
          value={teacherId}
          onChange={(id) => (setTeacherId(id), setNoTeacher(false))}
          options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.name }))}
          error={noTeacher ? t('admin.staffLeave.error.teacher') : null}
        />
        <FieldSelect
          label={t('admin.staffLeave.kind')}
          value={type}
          onChange={(value) => setType(value as StaffLeaveType)}
          options={LEAVE_TYPES.map((value) => ({ value, label: t(`staffLeave.type.${value}`) }))}
        />
        <DatePickerField
          label={t('staffLeave.start')}
          value={start}
          onChange={(value) => {
            setError(null);
            setStart(value);
            setEnd((prev) => (prev < value ? value : prev));
          }}
        />
        <DatePickerField
          label={t('staffLeave.end')}
          value={end}
          onChange={(value) => (setError(null), setEnd(value))}
          error={end < start ? t('admin.staffLeave.error.order') : null}
        />
        <Input
          label={t('staffLeave.reason')}
          hint={t('admin.staffLeave.reasonHint')}
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">{t('admin.staffLeave.addHint')}</p>
      </div>
    </SidePanel>
  );
}
