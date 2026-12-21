import { FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { apiErrorMessage, rosterApi, type Teacher, type TeacherHandoverSummary } from '../lib/roster-api';

type TeacherHandoverPanelProps = {
  teacher: { id: string; name: string };
  /** deactivate: hand over (if needed) then deactivate. handover: move work off an inactive teacher. */
  mode: 'deactivate' | 'handover';
  teachers: Teacher[];
  onClose: () => void;
  onDone: () => Promise<void>;
};

export function TeacherHandoverPanel({ teacher, mode, teachers, onClose, onDone }: TeacherHandoverPanelProps) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [summary, setSummary] = useState<TeacherHandoverSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toTeacherId, setToTeacherId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void rosterApi.getTeacherHandover(teacher.id).then((res) => {
      if (res.ok) setSummary(res.body);
      else setLoadError(apiErrorMessage(res.body, t('roster.error.load')));
    });
  }, [t, teacher.id]);

  const hasWork =
    summary != null && (summary.teaching_assignments.length > 0 || summary.class_teacher_of != null);
  const candidates = teachers.filter((row) => row.status === 'active' && row.id !== teacher.id);
  const formId = 'teacher-handover-form';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (
      hasWork &&
      !validation.validateFields([
        { key: 'toTeacherId', value: toTeacherId, message: t('form.validation.required') },
      ])
    ) {
      return;
    }
    if (mode === 'deactivate' && !window.confirm(t('roster.handover.confirmDeactivate', { name: teacher.name }))) {
      return;
    }
    setSaving(true);
    const res =
      mode === 'deactivate'
        ? await rosterApi.deactivateTeacher(teacher.id, hasWork ? toTeacherId : undefined)
        : await rosterApi.handOverTeacher(teacher.id, toTeacherId);
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onDone();
  }

  const submitLabel = mode === 'deactivate' ? t('roster.contacts.deactivate') : t('roster.handover.submit');

  return (
    <SidePanel
      title={t(mode === 'deactivate' ? 'roster.handover.titleDeactivate' : 'roster.handover.title', {
        name: teacher.name,
      })}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={mode === 'deactivate' ? 'destructive' : 'default'}
            disabled={summary == null || saving || (mode === 'handover' && !hasWork)}
          >
            {submitLabel}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id={formId} className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {loadError ? <ErrorState message={loadError} /> : null}
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        {summary == null && !loadError ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t('roster.handover.loading')}
          </p>
        ) : null}

        {summary != null && !hasWork ? (
          <p className="text-sm text-muted-foreground">{t('roster.handover.nothing')}</p>
        ) : null}

        {summary != null && hasWork ? (
          <>
            <p className="text-sm text-muted-foreground">{t('roster.handover.hint')}</p>
            <section className="flex flex-col gap-2 rounded-md border border-border px-3 py-3 text-sm">
              <h3 className="font-medium text-text">{t('roster.handover.stillHolds')}</h3>
              <ul className="flex flex-col gap-1 text-text">
                {summary.teaching_assignments.map((a) => (
                  <li key={a.id}>
                    {a.subject_name} — {a.class_label}
                  </li>
                ))}
                {summary.class_teacher_of ? (
                  <li>{t('roster.handover.classTeacherOf', { label: summary.class_teacher_of })}</li>
                ) : null}
              </ul>
              <p className="text-muted-foreground">
                {t('roster.handover.chatCount', { count: summary.chat_thread_count })}
              </p>
            </section>
            <FieldSelect
              label={t('roster.handover.to')}
              value={toTeacherId}
              onChange={(v) => {
                setToTeacherId(v);
                if (validation.isInvalid('toTeacherId')) validation.clearField('toTeacherId');
                if (validation.formError) validation.clearFormError();
              }}
              error={validation.fieldError('toTeacherId')}
              highlighted={validation.isHighlighted('toTeacherId')}
              shakeKey={validation.shakeKey('toTeacherId')}
            >
              {candidates.map((row) => (
                <FieldSelectItem key={row.id} value={row.id}>
                  {row.display_name}
                </FieldSelectItem>
              ))}
            </FieldSelect>
            {candidates.length === 0 ? (
              <p className="text-sm text-destructive">{t('roster.handover.noCandidates')}</p>
            ) : null}
          </>
        ) : null}
      </form>
    </SidePanel>
  );
}
