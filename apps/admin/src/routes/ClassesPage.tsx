import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PageEmpty, PageHeader, PageLayout } from '../components/PageLayout';
import { SidePanel } from '../components/SidePanel';
import {
  apiErrorMessage,
  rosterApi,
  type ClassKind,
  type ClassTeacher,
  type ClassWithDivisions,
  type Subject,
  type Teacher,
  type TeachingAssignment,
} from '../lib/roster-api';

type ClassesPageProps = { user: MeUser; onLogout: () => void };

type StaffTarget = { classId: string; divisionId: string };

type Panel =
  | { kind: 'create-class' }
  | { kind: 'add-division'; classId: string }
  | { kind: 'class-teacher'; target: StaffTarget }
  | { kind: 'teaching'; target: StaffTarget }
  | null;

export function ClassesPage({ user, onLogout }: ClassesPageProps) {
  const { t } = useTranslation();
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [classTeachers, setClassTeachers] = useState<ClassTeacher[]>([]);
  const [teaching, setTeaching] = useState<TeachingAssignment[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);

  const teacherById = useMemo(() => new Map(teachers.map((x) => [x.id, x])), [teachers]);
  const subjectById = useMemo(() => new Map(subjects.map((x) => [x.id, x])), [subjects]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [cl, ct, ta, te, su] = await Promise.all([
      rosterApi.listClasses(),
      rosterApi.listClassTeachers(),
      rosterApi.listTeachingAssignments(),
      rosterApi.listTeachers(),
      rosterApi.listSubjects(),
    ]);
    if (!cl.ok || !ct.ok || !ta.ok || !te.ok || !su.ok) {
      setError(t('roster.error.load'));
      setLoading(false);
      return;
    }
    setClasses(cl.body.items);
    setClassTeachers(ct.body.items);
    setTeaching(ta.body.items);
    setTeachers(te.body.items);
    setSubjects(su.body.items);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const standardClasses = classes.filter((c) => c.kind !== 'special');
  const specialClasses = classes.filter((c) => c.kind === 'special');

  function classTeacherFor(classId: string, divisionId: string) {
    return classTeachers.find((row) => row.class_id === classId && row.division_id === divisionId);
  }

  function teachingFor(classId: string, divisionId: string) {
    return teaching.filter((row) => row.class_id === classId && row.division_id === divisionId);
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout wide>
        <PageHeader
          title={t('roster.classes.title')}
          subtitle={t('roster.classes.subtitle')}
          action={<Button onClick={() => setPanel({ kind: 'create-class' })}>{t('roster.classes.addClass')}</Button>}
        />
        {error ? <ErrorState message={error} /> : null}
        {loading ? (
          <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
        ) : classes.length === 0 ? (
          <PageEmpty
            message={t('roster.classes.empty')}
            actionLabel={t('roster.classes.addClass')}
            onAction={() => setPanel({ kind: 'create-class' })}
          />
        ) : (
          <div className="flex flex-col gap-6">
            {standardClasses.length > 0 ? (
              <ClassGroup
                title={t('roster.classes.standardGroup')}
                classes={standardClasses}
                teacherById={teacherById}
                subjectById={subjectById}
                classTeacherFor={classTeacherFor}
                teachingFor={teachingFor}
                onAddDivision={(classId) => setPanel({ kind: 'add-division', classId })}
                onAssignClassTeacher={(target) => setPanel({ kind: 'class-teacher', target })}
                onAssignTeaching={(target) => setPanel({ kind: 'teaching', target })}
              />
            ) : null}
            {specialClasses.length > 0 ? (
              <ClassGroup
                title={t('roster.classes.specialGroup')}
                classes={specialClasses}
                teacherById={teacherById}
                subjectById={subjectById}
                classTeacherFor={classTeacherFor}
                teachingFor={teachingFor}
                onAddDivision={(classId) => setPanel({ kind: 'add-division', classId })}
                onAssignClassTeacher={(target) => setPanel({ kind: 'class-teacher', target })}
                onAssignTeaching={(target) => setPanel({ kind: 'teaching', target })}
              />
            ) : null}
          </div>
        )}
      </PageLayout>

      {panel?.kind === 'create-class' ? (
        <CreateClassPanel
          onClose={() => setPanel(null)}
          onCreated={async () => {
            setPanel(null);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}

      {panel?.kind === 'add-division' ? (
        <AddDivisionPanel
          classId={panel.classId}
          onClose={() => setPanel(null)}
          onCreated={async () => {
            setPanel(null);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}

      {panel?.kind === 'class-teacher' ? (
        <AssignClassTeacherPanel
          target={panel.target}
          classes={classes}
          teachers={teachers}
          onClose={() => setPanel(null)}
          onSaved={async () => {
            setPanel(null);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}

      {panel?.kind === 'teaching' ? (
        <AssignTeachingPanel
          target={panel.target}
          classes={classes}
          teachers={teachers}
          subjects={subjects}
          onClose={() => setPanel(null)}
          onSaved={async () => {
            setPanel(null);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}
    </AppShell>
  );
}

function ClassGroup({
  title,
  classes,
  teacherById,
  subjectById,
  classTeacherFor,
  teachingFor,
  onAddDivision,
  onAssignClassTeacher,
  onAssignTeaching,
}: {
  title: string;
  classes: ClassWithDivisions[];
  teacherById: Map<string, Teacher>;
  subjectById: Map<string, Subject>;
  classTeacherFor: (classId: string, divisionId: string) => ClassTeacher | undefined;
  teachingFor: (classId: string, divisionId: string) => TeachingAssignment[];
  onAddDivision: (classId: string) => void;
  onAssignClassTeacher: (target: StaffTarget) => void;
  onAssignTeaching: (target: StaffTarget) => void;
}) {
  const { t } = useTranslation();

  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      <ul className="flex flex-col gap-4">
        {classes.map((klass) => (
          <li key={klass.id} className="rounded-md border border-border p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-text">{klass.name}</p>
                {klass.kind === 'special' ? (
                  <Badge tone="muted">{t('roster.classes.kindSpecial')}</Badge>
                ) : (
                  <span className="text-sm text-muted-foreground">({klass.grade})</span>
                )}
              </div>
              <Button variant="ghost" onClick={() => onAddDivision(klass.id)}>
                {t('roster.classes.addDivision')}
              </Button>
            </div>
            {klass.divisions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('roster.classes.noDivisionsStaff')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {klass.divisions.map((division) => {
                  const classTeacher = classTeacherFor(klass.id, division.id);
                  const divisionTeaching = teachingFor(klass.id, division.id);
                  const target = { classId: klass.id, divisionId: division.id };
                  return (
                    <li key={division.id} className="rounded-md bg-muted/50 p-3">
                      <p className="mb-2 text-sm font-semibold text-text">{division.name}</p>
                      <div className="flex flex-col gap-2 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-muted-foreground">
                            {t('roster.classes.classTeacher')}:{' '}
                            <span className="text-text">
                              {classTeacher
                                ? (teacherById.get(classTeacher.teacher_id)?.display_name ??
                                  classTeacher.teacher_id)
                                : t('roster.classes.unassigned')}
                            </span>
                          </span>
                          <Button variant="ghost" onClick={() => onAssignClassTeacher(target)}>
                            {classTeacher
                              ? t('roster.classes.changeClassTeacher')
                              : t('roster.assignments.addClassTeacher')}
                          </Button>
                        </div>
                        <div>
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-muted-foreground">
                              {t('roster.assignments.teaching')}
                            </span>
                            <Button variant="ghost" onClick={() => onAssignTeaching(target)}>
                              {t('roster.assignments.addTeaching')}
                            </Button>
                          </div>
                          {divisionTeaching.length === 0 ? (
                            <p className="text-muted-foreground">{t('roster.classes.noTeaching')}</p>
                          ) : (
                            <ul className="flex flex-col gap-1">
                              {divisionTeaching.map((row) => (
                                <li key={row.id} className="text-text">
                                  {subjectById.get(row.subject_id)?.name ?? row.subject_id} →{' '}
                                  {teacherById.get(row.teacher_id)?.display_name ?? row.teacher_id}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FieldSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  required = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  required?: boolean;
}) {
  const { t } = useTranslation();
  const inputId = label.replace(/\s+/g, '-').toLowerCase();
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <label htmlFor={inputId} className="text-sm font-medium text-text">
        {label}
      </label>
      <select
        id={inputId}
        className="min-h-[var(--spacing-touch)] w-full rounded-md border-2 border-border bg-surface-elevated px-3 text-base text-text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      >
        {placeholder !== undefined ? <option value="">{placeholder || t('roster.select')}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function CreateClassPanel({
  onClose,
  onCreated,
  onError,
}: {
  onClose: () => void;
  onCreated: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ClassKind>('standard');
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [divisions, setDivisions] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (kind === 'standard' && !grade.trim()) {
      setFormError(t('roster.classes.gradeRequired'));
      return;
    }
    setSaving(true);
    setFormError(null);
    const res = await rosterApi.createClass({
      name: name.trim(),
      grade: grade.trim(),
      kind,
    });
    if (!res.ok) {
      setSaving(false);
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      setFormError(message);
      onError(message);
      return;
    }
    for (const divisionName of divisions
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)) {
      const divisionRes = await rosterApi.createDivision(res.body.id, divisionName);
      if (!divisionRes.ok) {
        setSaving(false);
        const message = apiErrorMessage(divisionRes.body, t('roster.error.action'));
        setFormError(message);
        onError(message);
        return;
      }
    }
    setSaving(false);
    await onCreated();
  }

  return (
    <SidePanel title={t('roster.classes.addClass')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <FieldSelect
          label={t('roster.classes.kind')}
          value={kind}
          onChange={(value) => setKind(value as ClassKind)}
          options={[
            { value: 'standard', label: t('roster.classes.kindStandard') },
            { value: 'special', label: t('roster.classes.kindSpecial') },
          ]}
          placeholder=""
        />
        <Input label={t('roster.classes.name')} value={name} onChange={(e) => setName(e.target.value)} required />
        {kind === 'standard' ? (
          <Input label={t('roster.classes.grade')} value={grade} onChange={(e) => setGrade(e.target.value)} required />
        ) : (
          <Input
            label={t('roster.classes.gradeOptional')}
            hint={t('roster.classes.specialGradeHint')}
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
          />
        )}
        <Input
          label={t('roster.classes.divisionsOptional')}
          hint={t('roster.classes.divisionsHint')}
          value={divisions}
          onChange={(e) => setDivisions(e.target.value)}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" disabled={saving || !name.trim()}>
            {t('roster.save')}
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}

function AddDivisionPanel({
  classId,
  onClose,
  onCreated,
  onError,
}: {
  classId: string;
  onClose: () => void;
  onCreated: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const res = await rosterApi.createDivision(classId, name.trim());
    setSaving(false);
    if (!res.ok) {
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      setFormError(message);
      onError(message);
      return;
    }
    await onCreated();
  }

  return (
    <SidePanel title={t('roster.classes.addDivision')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <Input label={t('roster.classes.name')} value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" disabled={saving || !name.trim()}>
            {t('roster.save')}
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}

function AssignClassTeacherPanel({
  target,
  classes,
  teachers,
  onClose,
  onSaved,
  onError,
}: {
  target: StaffTarget;
  classes: ClassWithDivisions[];
  teachers: Teacher[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [teacherId, setTeacherId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const klass = classes.find((c) => c.id === target.classId);
  const division = klass?.divisions.find((d) => d.id === target.divisionId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const res = await rosterApi.createClassTeacher({
      teacher_id: teacherId,
      class_id: target.classId,
      division_id: target.divisionId,
    });
    setSaving(false);
    if (!res.ok) {
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      setFormError(message);
      onError(message);
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel title={t('roster.assignments.addClassTeacher')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <p className="text-sm text-muted-foreground">
          {klass?.name} / {division?.name}
        </p>
        <FieldSelect
          label={t('roster.assignments.teacher')}
          value={teacherId}
          onChange={setTeacherId}
          options={teachers.map((te) => ({ value: te.id, label: te.display_name }))}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" disabled={saving || !teacherId}>
            {t('roster.save')}
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}

function AssignTeachingPanel({
  target,
  classes,
  teachers,
  subjects,
  onClose,
  onSaved,
  onError,
}: {
  target: StaffTarget;
  classes: ClassWithDivisions[];
  teachers: Teacher[];
  subjects: Subject[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [startsOn, setStartsOn] = useState(new Date().toISOString().slice(0, 10));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const klass = classes.find((c) => c.id === target.classId);
  const division = klass?.divisions.find((d) => d.id === target.divisionId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const res = await rosterApi.createTeachingAssignment({
      teacher_id: teacherId,
      class_id: target.classId,
      division_id: target.divisionId,
      subject_id: subjectId,
      starts_on: startsOn,
    });
    setSaving(false);
    if (!res.ok) {
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      setFormError(message);
      onError(message);
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel title={t('roster.assignments.addTeaching')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <p className="text-sm text-muted-foreground">
          {klass?.name} / {division?.name}
        </p>
        <FieldSelect
          label={t('roster.assignments.teacher')}
          value={teacherId}
          onChange={setTeacherId}
          options={teachers.map((te) => ({ value: te.id, label: te.display_name }))}
        />
        <FieldSelect
          label={t('roster.classes.subjects')}
          value={subjectId}
          onChange={setSubjectId}
          options={subjects.map((s) => ({ value: s.id, label: s.name }))}
        />
        <Input
          label={t('roster.assignments.startsOn')}
          type="date"
          value={startsOn}
          onChange={(e) => setStartsOn(e.target.value)}
          required
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" disabled={saving || !teacherId || !subjectId}>
            {t('roster.save')}
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}
