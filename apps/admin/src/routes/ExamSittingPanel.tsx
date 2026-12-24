import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import type { ExamSitting } from '../lib/exam-plans-api';

/** F37 — date and time of one subject's exam. */
export function ExamSittingPanel({
  sitting,
  subjects,
  onClose,
  onSave,
}: {
  sitting?: ExamSitting;
  subjects: { id: string; name: string }[];
  onClose: () => void;
  onSave: (sitting: ExamSitting) => Promise<string | null>;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<ExamSitting>(
    sitting ?? { subject_id: '', date: '', start: '10:00', end: '12:00', note: '' },
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function change(next: Partial<ExamSitting>) {
    setForm((current) => ({ ...current, ...next }));
    setError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.subject_id) return setError('subject');
    if (!form.date) return setError('date');
    if (!form.start || !form.end || form.start >= form.end) return setError('times');
    setSaving(true);
    const failed = await onSave({ ...form, note: form.note.trim() });
    setSaving(false);
    if (failed) setError(failed === 'OVERLAP' ? failed : 'save');
  }

  return (
    <SidePanel
      title={t(sitting ? 'admin.examTimetable.edit' : 'admin.examTimetable.add')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={t(`admin.examTimetable.error.${error}`)} /> : null}
          <SidePanelFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('roster.cancel')}
            </Button>
            <Button type="submit" form="exam-sitting-form" disabled={saving}>
              {t('roster.save')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <form
        id="exam-sitting-form"
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <FieldSelect
          label={t('admin.examTimetable.subject')}
          value={form.subject_id}
          onChange={(subject_id) => change({ subject_id })}
          options={subjects.map((s) => ({ value: s.id, label: s.name }))}
        />
        <DatePickerField
          label={t('admin.examTimetable.date')}
          value={form.date}
          onChange={(date) => change({ date })}
        />
        <div className="flex gap-3">
          <Input
            label={t('admin.timetable.start')}
            type="time"
            value={form.start}
            onChange={(e) => change({ start: e.target.value })}
            required
          />
          <Input
            label={t('admin.timetable.end')}
            type="time"
            value={form.end}
            onChange={(e) => change({ end: e.target.value })}
            required
          />
        </div>
        <Input
          label={t('admin.examTimetable.note')}
          hint={t('admin.examTimetable.noteHint')}
          value={form.note}
          maxLength={80}
          onChange={(e) => change({ note: e.target.value })}
        />
      </form>
    </SidePanel>
  );
}
