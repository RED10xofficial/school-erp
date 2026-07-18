import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import {
  apiErrorMessage,
  rosterApi,
  type ClassTeacher,
  type ClassWithDivisions,
  type Subject,
  type Teacher,
  type TeachingAssignment,
} from '../lib/roster-api';

type AssignmentsPageProps = { onLogout: () => void };

export function AssignmentsPage({ onLogout }: AssignmentsPageProps) {
  const { t } = useTranslation();
  const [classTeachers, setClassTeachers] = useState<ClassTeacher[]>([]);
  const [teaching, setTeaching] = useState<TeachingAssignment[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<'classTeacher' | 'teaching' | null>(null);

  const teacherById = useMemo(() => new Map(teachers.map((x) => [x.id, x])), [teachers]);
  const classById = useMemo(() => new Map(classes.map((x) => [x.id, x])), [classes]);
  const subjectById = useMemo(() => new Map(subjects.map((x) => [x.id, x])), [subjects]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [ct, ta, te, cl, su] = await Promise.all([
      rosterApi.listClassTeachers(),
      rosterApi.listTeachingAssignments(),
      rosterApi.listTeachers(),
      rosterApi.listClasses(),
      rosterApi.listSubjects(),
    ]);
    if (!ct.ok || !ta.ok || !te.ok || !cl.ok || !su.ok) {
      setError(t('roster.error.load'));
      setLoading(false);
      return;
    }
    setClassTeachers(ct.body.items);
    setTeaching(ta.body.items);
    setTeachers(te.body.items);
    setClasses(cl.body.items);
    setSubjects(su.body.items);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  function divisionName(classId: string, divisionId: string) {
    return classes.find((c) => c.id === classId)?.divisions.find((d) => d.id === divisionId)?.name ?? divisionId;
  }

  return (
    <AppShell onLogout={onLogout}>
      <div className="flex flex-col gap-6">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-lg font-semibold text-text">{t('roster.assignments.title')}</h1>
            <div className="flex gap-2">
              <Button onClick={() => setModal('classTeacher')}>{t('roster.assignments.addClassTeacher')}</Button>
              <Button variant="ghost" onClick={() => setModal('teaching')}>
                {t('roster.assignments.addTeaching')}
              </Button>
            </div>
          </div>
          {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}
          {loading ? (
            <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
          ) : (
            <>
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">{t('roster.assignments.classTeachers')}</h2>
              {classTeachers.length === 0 ? (
                <p className="mb-4 text-sm text-muted-foreground">{t('roster.assignments.emptyClassTeachers')}</p>
              ) : (
                <ul className="mb-6 flex flex-col gap-2 text-sm">
                  {classTeachers.map((row) => (
                    <li key={row.id} className="rounded-md border border-border px-3 py-2">
                      {teacherById.get(row.teacher_id)?.display_name ?? row.teacher_id} →{' '}
                      {classById.get(row.class_id)?.name ?? row.class_id} /{' '}
                      {divisionName(row.class_id, row.division_id)}
                    </li>
                  ))}
                </ul>
              )}
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">{t('roster.assignments.teaching')}</h2>
              {teaching.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('roster.assignments.emptyTeaching')}</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {teaching.map((row) => (
                    <li key={row.id} className="rounded-md border border-border px-3 py-2">
                      {teacherById.get(row.teacher_id)?.display_name ?? row.teacher_id} →{' '}
                      {subjectById.get(row.subject_id)?.name ?? row.subject_id} ({classById.get(row.class_id)?.name} /{' '}
                      {divisionName(row.class_id, row.division_id)}) · {row.starts_on}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Card>
      </div>

      {modal ? (
        <AssignmentModal
          kind={modal}
          teachers={teachers}
          classes={classes}
          subjects={subjects}
          onClose={() => setModal(null)}
          onSaved={async () => {
            setModal(null);
            await load();
          }}
        />
      ) : null}
    </AppShell>
  );
}

function AssignmentModal({
  kind,
  teachers,
  classes,
  subjects,
  onClose,
  onSaved,
}: {
  kind: 'classTeacher' | 'teaching';
  teachers: Teacher[];
  classes: ClassWithDivisions[];
  subjects: Subject[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [teacherId, setTeacherId] = useState('');
  const [classId, setClassId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [startsOn, setStartsOn] = useState(new Date().toISOString().slice(0, 10));
  const [formError, setFormError] = useState<string | null>(null);

  const divisions = classes.find((c) => c.id === classId)?.divisions ?? [];

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const res =
      kind === 'classTeacher'
        ? await rosterApi.createClassTeacher({ teacher_id: teacherId, class_id: classId, division_id: divisionId })
        : await rosterApi.createTeachingAssignment({
            teacher_id: teacherId,
            class_id: classId,
            division_id: divisionId,
            subject_id: subjectId,
            starts_on: startsOn,
          });
    if (!res.ok) {
      setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    onSaved();
  }

  return (
    <Modal
      title={kind === 'classTeacher' ? t('roster.assignments.addClassTeacher') : t('roster.assignments.addTeaching')}
      onClose={onClose}
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <SelectField label={t('roster.assignments.teacher')} value={teacherId} onChange={setTeacherId}>
          {teachers.map((te) => (
            <option key={te.id} value={te.id}>
              {te.display_name}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('roster.students.class')} value={classId} onChange={(v) => { setClassId(v); setDivisionId(''); }}>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('roster.students.division')} value={divisionId} onChange={setDivisionId}>
          {divisions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </SelectField>
        {kind === 'teaching' ? (
          <>
            <SelectField label={t('roster.classes.subjects')} value={subjectId} onChange={setSubjectId}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
            <label className="flex flex-col gap-2 text-sm">
              <span className="font-medium text-text">{t('roster.assignments.startsOn')}</span>
              <input
                type="date"
                className="min-h-[var(--spacing-touch)] rounded-md border-2 border-border bg-surface-elevated px-3"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
                required
              />
            </label>
          </>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit">{t('roster.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <label className="flex flex-col gap-2 text-sm">
      <span className="font-medium text-text">{label}</span>
      <select
        className="min-h-[var(--spacing-touch)] rounded-md border-2 border-border bg-surface-elevated px-3"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
      >
        <option value="">{t('roster.select')}</option>
        {children}
      </select>
    </label>
  );
}
