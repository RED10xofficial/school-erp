import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { StudentSearchField } from '../components/StudentSearchField';
import { schoolDateTime } from '../lib/announcements-display';
import { childHealthApi, OUTCOMES, saveError, type Outcome, type SickRoomVisit } from '../lib/child-health-api';
import { rosterApi, type StudentAdmin } from '../lib/roster-api';

type Errors = Partial<Record<'student' | 'when' | 'problem' | 'action', string>>;

/** F39 — write down a sick-room visit, or change one. The parents read it in the app. */
export function SickRoomVisitPanel({
  visit,
  onClose,
  onSaved,
}: {
  visit: SickRoomVisit | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [studentId, setStudentId] = useState('');
  const [date, setDate] = useState(visit?.date ?? schoolDateTime().slice(0, 10));
  const [time, setTime] = useState(visit?.time ?? schoolDateTime().slice(11));
  const [problem, setProblem] = useState(visit?.problem ?? '');
  const [action, setAction] = useState(visit?.action ?? '');
  const [outcome, setOutcome] = useState<Outcome>(visit?.outcome ?? 'resting');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  useEffect(() => {
    if (visit) return;
    void rosterApi.listStudents().then((res) => {
      if (res.ok) setStudents(res.body.items);
      else setFormError(t('admin.health.error.load'));
    });
  }, [visit, t]);

  const clear = (field: keyof Errors) => setErrors((prev) => ({ ...prev, [field]: undefined }));

  async function save() {
    const next: Errors = {
      ...(visit || studentId ? {} : { student: t('admin.health.error.student') }),
      ...(date && time && `${date}T${time}` <= schoolDateTime() ? {} : { when: t('admin.health.error.BAD_TIME') }),
      ...(problem.trim() ? {} : { problem: t('admin.health.error.problem') }),
      ...(action.trim() ? {} : { action: t('admin.health.error.action') }),
    };
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    const input = { time, problem: problem.trim(), action: action.trim(), outcome };
    const res = visit
      ? await childHealthApi.changeVisit(visit.id, input)
      : await childHealthApi.addVisit({ ...input, student_id: studentId, date });
    setSaving(false);
    if (res.ok) return onSaved();
    setFormError(t(saveError(res.body.error?.code)));
  }

  async function remove() {
    if (!visit) return;
    setSaving(true);
    const res = await childHealthApi.removeVisit(visit.id);
    setSaving(false);
    if (res.ok || res.body.error?.code === 'NOT_FOUND') return onSaved();
    setFormError(t('admin.health.error.save'));
  }

  const footer = askDelete ? (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text">{t('admin.health.visits.deleteAsk')}</p>
      <SidePanelFooter>
        <Button variant="ghost" onClick={() => setAskDelete(false)}>
          {t('common.cancel')}
        </Button>
        <Button variant="destructive" disabled={saving} onClick={() => void remove()}>
          {t('admin.health.visits.delete')}
        </Button>
      </SidePanelFooter>
    </div>
  ) : (
    <SidePanelFooter>
      {visit ? (
        <Button variant="ghost" onClick={() => setAskDelete(true)}>
          {t('admin.health.visits.delete')}
        </Button>
      ) : null}
      <Button disabled={saving} onClick={() => void save()}>
        {t('roster.save')}
      </Button>
    </SidePanelFooter>
  );

  return (
    <SidePanel
      title={t(visit ? 'admin.health.visits.change' : 'admin.health.visits.add')}
      onClose={onClose}
      footer={
        <>
          {formError ? (
            <div className="mb-3">
              <ErrorState message={formError} />
            </div>
          ) : null}
          {footer}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {visit ? (
          <p className="font-medium text-text">
            {visit.student_name}, {visit.class_label}
          </p>
        ) : (
          <StudentSearchField
            id="visit-student"
            label={t('admin.pickups.col.child')}
            students={students}
            value={studentId}
            onChange={(id) => (setStudentId(id), clear('student'))}
            error={errors.student}
          />
        )}
        {visit ? null : <DatePickerField label={t('admin.health.date')} value={date} onChange={(next) => (setDate(next), clear('when'))} />}
        <Input
          id="visit-time"
          type="time"
          label={t('admin.health.time')}
          value={time}
          required
          error={errors.when}
          onChange={(e) => (setTime(e.target.value), clear('when'))}
        />
        <Input
          id="visit-problem"
          label={t('admin.health.problem')}
          hint={t('admin.health.problemHint')}
          value={problem}
          required
          maxLength={300}
          error={errors.problem}
          onChange={(e) => (setProblem(e.target.value), clear('problem'))}
        />
        <Input
          id="visit-action"
          label={t('admin.health.action')}
          hint={t('admin.health.actionHint')}
          value={action}
          required
          maxLength={500}
          error={errors.action}
          onChange={(e) => (setAction(e.target.value), clear('action'))}
        />
        <FieldSelect
          label={t('admin.health.outcome')}
          value={outcome}
          onChange={(value) => setOutcome(value as Outcome)}
          options={OUTCOMES.map((value) => ({ value, label: t(`health.outcome.${value}`) }))}
        />
        <p className="text-sm text-muted-foreground">{t('admin.health.visits.parentsSee')}</p>
      </div>
    </SidePanel>
  );
}
