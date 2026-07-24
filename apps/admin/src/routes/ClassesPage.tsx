import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { BookPlus, ChevronRight, Plus, UserMinus, UserRoundCog } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { DatePickerField } from '../components/DatePickerField';
import { DataTable, PageHeader, PageLayout, SortableTableHeadCell, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { FieldSelect } from '../components/FieldSelect';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { TableSearch } from '../components/TableSearch';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { TablePagination } from '../components/TablePagination';
import { useTableSort } from '../hooks/useTableSort';
import { useTablePagination, DEFAULT_TABLE_PAGE_SIZE } from '../hooks/useTablePagination';
import { matchesTableSearch } from '../lib/table-search';
import { sortTableRows } from '../lib/table-sort';
import { cn } from '@/lib/utils';
import { useValidatedForm, type FieldValidationRule } from '../hooks/useValidatedForm';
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

type DivisionSortKey = 'class' | 'division' | 'teacher' | 'teaching';

type TeachingAssignmentRow = {
  id: string;
  subjectName: string;
  teacherName: string;
};

type DivisionStaffRow = {
  rowKey: string;
  classId: string;
  className: string;
  grade: string;
  kind: ClassKind;
  divisionId: string | null;
  divisionName: string;
  classTeacherName: string;
  teachingSummary: string;
  teachingAssignments: TeachingAssignmentRow[];
  target: StaffTarget | null;
};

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
  const [search, setSearch] = useState('');
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);
  const [removingTeachingId, setRemovingTeachingId] = useState<string | null>(null);
  const { sortKey, sortDirection, toggleSort } = useTableSort<DivisionSortKey>('class');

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

  const filteredClasses = useMemo(
    () =>
      classes.filter((klass) =>
        matchesClassSearch(klass, search, classTeachers, teaching, teacherById, subjectById),
      ),
    [classTeachers, classes, search, subjectById, teacherById, teaching],
  );

  const divisionRows = useMemo(() => {
    const rows = buildDivisionStaffRows(
      filteredClasses,
      classTeachers,
      teaching,
      teacherById,
      subjectById,
      t,
    );
    return sortTableRows(rows, sortKey, sortDirection, (row, key) => {
      switch (key as DivisionSortKey) {
        case 'division':
          return row.divisionName;
        case 'teacher':
          return row.classTeacherName;
        case 'teaching':
          return row.teachingSummary;
        case 'class':
        default:
          return `${row.className} ${row.grade}`;
      }
    });
  }, [
    classTeachers,
    filteredClasses,
    sortDirection,
    sortKey,
    subjectById,
    t,
    teacherById,
    teaching,
  ]);

  const pagination = useTablePagination(divisionRows, DEFAULT_TABLE_PAGE_SIZE, search, sortKey, sortDirection);

  useEffect(() => {
    setExpandedRowKey(null);
  }, [pagination.page]);

  function openClassTeacher(target: StaffTarget) {
    setPanel({ kind: 'class-teacher', target });
  }

  function openTeaching(target: StaffTarget) {
    setPanel({ kind: 'teaching', target });
  }

  function openAddDivision(classId: string) {
    setPanel({ kind: 'add-division', classId });
  }

  async function handleRemoveTeaching(assignmentId: string) {
    setRemovingTeachingId(assignmentId);
    const res = await rosterApi.deleteTeachingAssignment(assignmentId);
    setRemovingTeachingId(null);
    if (!res.ok) {
      setError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await load();
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('roster.classes.title')}
          subtitle={t('roster.classes.subtitle')}
          action={<Button onClick={() => setPanel({ kind: 'create-class' })}>{t('roster.classes.addClass')}</Button>}
        />
        {error ? <ErrorState message={error} onRetry={load} /> : null}
        {!loading && classes.length > 0 ? (
          <TableSearch
            value={search}
            onChange={setSearch}
            label={t('roster.table.searchLabel')}
            placeholder={t('roster.classes.searchPlaceholder')}
          />
        ) : null}
        <DataTable
          footer={
            <TablePagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.totalItems}
              rangeFrom={pagination.rangeFrom}
              rangeTo={pagination.rangeTo}
              onPageChange={pagination.setPage}
            />
          }
        >
          <TableHead>
            <tr>
              <TableHeadCell className="w-10 px-2">
                <span className="sr-only">{t('roster.classes.expandRow')}</span>
              </TableHeadCell>
              <SortableTableHeadCell
                label={t('roster.classes.name')}
                sortKey="class"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={(key) => toggleSort(key as DivisionSortKey)}
              />
              <SortableTableHeadCell
                label={t('roster.classes.divisions')}
                sortKey="division"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={(key) => toggleSort(key as DivisionSortKey)}
              />
              <SortableTableHeadCell
                label={t('roster.classes.classTeacher')}
                sortKey="teacher"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={(key) => toggleSort(key as DivisionSortKey)}
              />
              <SortableTableHeadCell
                label={t('roster.assignments.teaching')}
                sortKey="teaching"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={(key) => toggleSort(key as DivisionSortKey)}
              />
              <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={6} />
            ) : classes.length === 0 ? (
              <TableEmptyRow
                colSpan={6}
                message={t('roster.classes.empty')}
                actionLabel={t('roster.classes.addClass')}
                onAction={() => setPanel({ kind: 'create-class' })}
              />
            ) : divisionRows.length === 0 ? (
              <TableEmptyRow colSpan={6} message={t('roster.table.noMatches')} />
            ) : (
              pagination.pageItems.map((row) => (
                <DivisionStaffTableRow
                  key={row.rowKey}
                  row={row}
                  expanded={expandedRowKey === row.rowKey}
                  onToggle={() =>
                    setExpandedRowKey((current) => (current === row.rowKey ? null : row.rowKey))
                  }
                  onOpenClassTeacher={openClassTeacher}
                  onOpenTeaching={openTeaching}
                  onOpenAddDivision={openAddDivision}
                  onRemoveTeaching={handleRemoveTeaching}
                  removingTeachingId={removingTeachingId}
                />
              ))
            )}
          </tbody>
        </DataTable>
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

function DivisionStaffTableRow({
  row,
  expanded,
  onToggle,
  onOpenClassTeacher,
  onOpenTeaching,
  onOpenAddDivision,
  onRemoveTeaching,
  removingTeachingId,
}: {
  row: DivisionStaffRow;
  expanded: boolean;
  onToggle: () => void;
  onOpenClassTeacher: (target: StaffTarget) => void;
  onOpenTeaching: (target: StaffTarget) => void;
  onOpenAddDivision: (classId: string) => void;
  onRemoveTeaching: (assignmentId: string) => void;
  removingTeachingId: string | null;
}) {
  const { t } = useTranslation();
  const canExpand = row.target !== null;
  const rowLabel = row.divisionName
    ? `${row.className} · ${row.divisionName}`
    : row.className;

  return (
    <Fragment>
      <tr
        className={cn(canExpand && 'cursor-pointer hover:bg-muted/40', expanded && 'bg-muted/30')}
        tabIndex={canExpand ? 0 : undefined}
        aria-expanded={canExpand ? expanded : undefined}
        aria-label={
          canExpand
            ? expanded
              ? t('roster.classes.collapseDivision', { name: rowLabel })
              : t('roster.classes.expandDivision', { name: rowLabel })
            : undefined
        }
        onClick={canExpand ? onToggle : undefined}
        onKeyDown={(event) => {
          if (!canExpand) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onToggle();
          }
        }}
      >
        <td className="w-10 px-2 py-3 text-muted-foreground">
          {canExpand ? (
            <ChevronRight
              className={cn('size-4 shrink-0 transition-transform duration-200', expanded && 'rotate-90')}
              aria-hidden
            />
          ) : null}
        </td>
        <td className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-text">{row.className}</span>
            {row.kind === 'special' ? (
              <Badge tone="muted">{t('roster.classes.kindSpecial')}</Badge>
            ) : row.grade ? (
              <span className="text-sm text-muted-foreground">({row.grade})</span>
            ) : null}
          </div>
        </td>
        <td className="px-4 py-3 text-muted-foreground">
          {row.divisionName ? row.divisionName : t('roster.classes.noDivisions')}
        </td>
        <td className="px-4 py-3 text-muted-foreground">
          {row.target ? row.classTeacherName || t('roster.classes.unassigned') : '—'}
        </td>
        <td className="px-4 py-3 text-muted-foreground">
          {row.teachingSummary ? row.teachingSummary : '—'}
        </td>
        <td className="px-4 py-3 text-center" onClick={(event) => event.stopPropagation()}>
          <TableRowActionsMenu
            triggerLabel={t('roster.table.openActionsFor', { name: rowLabel })}
            triggerTitle={t('roster.table.openActions')}
            actions={[
              {
                id: 'add-division',
                label: t('roster.classes.addDivision'),
                icon: Plus,
                onSelect: () => onOpenAddDivision(row.classId),
              },
              ...(row.target
                ? [
                    {
                      id: 'class-teacher',
                      label: row.classTeacherName
                        ? t('roster.classes.changeClassTeacher')
                        : t('roster.assignments.addClassTeacher'),
                      icon: UserRoundCog,
                      onSelect: () => onOpenClassTeacher(row.target!),
                    },
                    {
                      id: 'teaching',
                      label: t('roster.assignments.addTeaching'),
                      icon: BookPlus,
                      onSelect: () => onOpenTeaching(row.target!),
                    },
                  ]
                : []),
            ]}
          />
        </td>
      </tr>
      {expanded && row.target ? (
        <tr>
          <td colSpan={6} className="bg-surface-sunken px-4 py-4">
            <div className="flex flex-col gap-4 pl-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <p className="text-sm text-muted-foreground">
                  {t('roster.classes.classTeacher')}:{' '}
                  <span className="font-medium text-text">
                    {row.classTeacherName || t('roster.classes.unassigned')}
                  </span>
                </p>
                <Button
                  variant="ghost"
                  onClick={() => onOpenClassTeacher(row.target!)}
                >
                  {row.classTeacherName
                    ? t('roster.classes.changeClassTeacher')
                    : t('roster.assignments.addClassTeacher')}
                </Button>
              </div>
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-text">{t('roster.assignments.teaching')}</p>
                  <Button variant="ghost" onClick={() => onOpenTeaching(row.target!)}>
                    {t('roster.assignments.addTeaching')}
                  </Button>
                </div>
                {row.teachingAssignments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('roster.classes.noTeaching')}</p>
                ) : (
                  <div className="overflow-x-auto rounded-md border border-border bg-surface-elevated">
                    <table className="min-w-full text-sm">
                      <thead className="bg-surface-sunken text-left">
                        <tr>
                          <th scope="col" className="px-3 py-2 font-medium text-text">
                            {t('roster.classes.subjects')}
                          </th>
                          <th scope="col" className="px-3 py-2 font-medium text-text">
                            {t('roster.assignments.teacher')}
                          </th>
                          <th scope="col" className="w-12 px-3 py-2">
                            <span className="sr-only">{t('roster.table.actions')}</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {row.teachingAssignments.map((assignment) => (
                          <tr key={assignment.id} className="border-t border-border">
                            <td className="px-3 py-2 text-text">{assignment.subjectName}</td>
                            <td className="px-3 py-2 text-muted-foreground">{assignment.teacherName}</td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-9 text-muted-foreground hover:text-destructive"
                                disabled={removingTeachingId === assignment.id}
                                title={t('roster.assignments.removeTeaching')}
                                aria-label={t('roster.assignments.removeTeaching')}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void onRemoveTeaching(assignment.id);
                                }}
                              >
                                <UserMinus className="size-4" aria-hidden />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}

function buildDivisionStaffRows(
  classes: ClassWithDivisions[],
  classTeachers: ClassTeacher[],
  teaching: TeachingAssignment[],
  teacherById: Map<string, Teacher>,
  subjectById: Map<string, Subject>,
  t: TFunction,
): DivisionStaffRow[] {
  const rows: DivisionStaffRow[] = [];

  for (const klass of classes) {
    if (klass.divisions.length === 0) {
      rows.push({
        rowKey: `${klass.id}:none`,
        classId: klass.id,
        className: klass.name,
        grade: klass.grade ?? '',
        kind: klass.kind,
        divisionId: null,
        divisionName: '',
        classTeacherName: '',
        teachingSummary: '',
        teachingAssignments: [],
        target: null,
      });
      continue;
    }

    for (const division of klass.divisions) {
      const classTeacher = classTeachers.find(
        (row) => row.class_id === klass.id && row.division_id === division.id,
      );
      const divisionTeaching = teaching.filter(
        (row) => row.class_id === klass.id && row.division_id === division.id,
      );
      const teachingAssignments: TeachingAssignmentRow[] = divisionTeaching.map((assignment) => ({
        id: assignment.id,
        subjectName: subjectById.get(assignment.subject_id)?.name ?? assignment.subject_id,
        teacherName: teacherById.get(assignment.teacher_id)?.display_name ?? assignment.teacher_id,
      }));
      const teachingSummary =
        teachingAssignments.length === 0
          ? ''
          : teachingAssignments.length <= 2
            ? teachingAssignments.map((a) => `${a.subjectName} → ${a.teacherName}`).join(', ')
            : t('roster.classes.teachingCount', { count: teachingAssignments.length });

      rows.push({
        rowKey: `${klass.id}:${division.id}`,
        classId: klass.id,
        className: klass.name,
        grade: klass.grade ?? '',
        kind: klass.kind,
        divisionId: division.id,
        divisionName: division.name,
        classTeacherName: classTeacher
          ? (teacherById.get(classTeacher.teacher_id)?.display_name ?? classTeacher.teacher_id)
          : '',
        teachingSummary,
        teachingAssignments,
        target: { classId: klass.id, divisionId: division.id },
      });
    }
  }

  return rows;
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
  const validation = useValidatedForm();
  const [kind, setKind] = useState<ClassKind>('standard');
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [divisions, setDivisions] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const rules: FieldValidationRule[] = [{ key: 'name', value: name, message: t('form.validation.required') }];
    if (kind === 'standard') {
      rules.push({ key: 'grade', value: grade, message: t('roster.classes.gradeRequired') });
    }
    if (!validation.validateFields(rules)) return;

    setSaving(true);
    const res = await rosterApi.createClass({
      name: name.trim(),
      grade: grade.trim(),
      kind,
    });
    if (!res.ok) {
      setSaving(false);
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      validation.setFormError(message);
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
        validation.setFormError(message);
        onError(message);
        return;
      }
    }
    setSaving(false);
    await onCreated();
  }

  function touchField(field: 'name' | 'grade') {
    if (validation.isInvalid(field)) validation.clearField(field);
    if (validation.formError) validation.clearFormError();
  }

  return (
    <SidePanel
      title={t('roster.classes.addClass')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="class-create-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="class-create-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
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
        <Input
          label={t('roster.classes.name')}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            touchField('name');
          }}
          error={validation.fieldError('name')}
          highlighted={validation.isHighlighted('name')}
          shakeKey={validation.shakeKey('name')}
          required
        />
        {kind === 'standard' ? (
          <Input
            label={t('roster.classes.grade')}
            value={grade}
            onChange={(e) => {
              setGrade(e.target.value);
              touchField('grade');
            }}
            error={validation.fieldError('grade')}
            highlighted={validation.isHighlighted('grade')}
            shakeKey={validation.shakeKey('grade')}
            required
          />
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
  const validation = useValidatedForm();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (!validation.validateFields([{ key: 'name', value: name, message: t('form.validation.required') }])) {
      return;
    }

    setSaving(true);
    const res = await rosterApi.createDivision(classId, name.trim());
    setSaving(false);
    if (!res.ok) {
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      validation.setFormError(message);
      onError(message);
      return;
    }
    await onCreated();
  }

  return (
    <SidePanel
      title={t('roster.classes.addDivision')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="division-create-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="division-create-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          label={t('roster.classes.name')}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (validation.isInvalid('name')) validation.clearField('name');
            if (validation.formError) validation.clearFormError();
          }}
          error={validation.fieldError('name')}
          highlighted={validation.isHighlighted('name')}
          shakeKey={validation.shakeKey('name')}
          required
        />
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
  const validation = useValidatedForm();
  const [teacherId, setTeacherId] = useState('');
  const [saving, setSaving] = useState(false);

  const klass = classes.find((c) => c.id === target.classId);
  const division = klass?.divisions.find((d) => d.id === target.divisionId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (
      !validation.validateFields([
        { key: 'teacherId', value: teacherId, message: t('form.validation.required') },
      ])
    ) {
      return;
    }

    setSaving(true);
    const res = await rosterApi.createClassTeacher({
      teacher_id: teacherId,
      class_id: target.classId,
      division_id: target.divisionId,
    });
    setSaving(false);
    if (!res.ok) {
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      validation.setFormError(message);
      onError(message);
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={t('roster.assignments.addClassTeacher')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="class-teacher-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="class-teacher-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-muted-foreground">
          {klass?.name} / {division?.name}
        </p>
        <FieldSelect
          label={t('roster.assignments.teacher')}
          value={teacherId}
          onChange={(value) => {
            setTeacherId(value);
            if (validation.isInvalid('teacherId')) validation.clearField('teacherId');
            if (validation.formError) validation.clearFormError();
          }}
          options={teachers.map((te) => ({ value: te.id, label: te.display_name }))}
          error={validation.fieldError('teacherId')}
          highlighted={validation.isHighlighted('teacherId')}
          shakeKey={validation.shakeKey('teacherId')}
        />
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
  const validation = useValidatedForm();
  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [startsOn, setStartsOn] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const klass = classes.find((c) => c.id === target.classId);
  const division = klass?.divisions.find((d) => d.id === target.divisionId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (
      !validation.validateFields([
        { key: 'teacherId', value: teacherId, message: t('form.validation.required') },
        { key: 'subjectId', value: subjectId, message: t('form.validation.required') },
      ])
    ) {
      return;
    }

    setSaving(true);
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
      validation.setFormError(message);
      onError(message);
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={t('roster.assignments.addTeaching')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="teaching-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="teaching-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-muted-foreground">
          {klass?.name} / {division?.name}
        </p>
        <FieldSelect
          label={t('roster.assignments.teacher')}
          value={teacherId}
          onChange={(value) => {
            setTeacherId(value);
            if (validation.isInvalid('teacherId')) validation.clearField('teacherId');
            if (validation.formError) validation.clearFormError();
          }}
          options={teachers.map((te) => ({ value: te.id, label: te.display_name }))}
          error={validation.fieldError('teacherId')}
          highlighted={validation.isHighlighted('teacherId')}
          shakeKey={validation.shakeKey('teacherId')}
        />
        <FieldSelect
          label={t('roster.classes.subjects')}
          value={subjectId}
          onChange={(value) => {
            setSubjectId(value);
            if (validation.isInvalid('subjectId')) validation.clearField('subjectId');
            if (validation.formError) validation.clearFormError();
          }}
          options={subjects.map((s) => ({ value: s.id, label: s.name }))}
          error={validation.fieldError('subjectId')}
          highlighted={validation.isHighlighted('subjectId')}
          shakeKey={validation.shakeKey('subjectId')}
        />
        <DatePickerField
          label={t('roster.assignments.startsOn')}
          value={startsOn}
          onChange={setStartsOn}
        />
      </form>
    </SidePanel>
  );
}

function matchesClassSearch(
  klass: ClassWithDivisions,
  query: string,
  classTeachers: ClassTeacher[],
  teaching: TeachingAssignment[],
  teacherById: Map<string, Teacher>,
  subjectById: Map<string, Subject>,
): boolean {
  const fields: string[] = [klass.name, klass.grade ?? ''];
  for (const division of klass.divisions) {
    fields.push(division.name);
    const classTeacher = classTeachers.find(
      (row) => row.class_id === klass.id && row.division_id === division.id,
    );
    if (classTeacher) {
      fields.push(teacherById.get(classTeacher.teacher_id)?.display_name ?? '');
    }
    for (const row of teaching.filter(
      (assignment) => assignment.class_id === klass.id && assignment.division_id === division.id,
    )) {
      fields.push(teacherById.get(row.teacher_id)?.display_name ?? '');
      fields.push(subjectById.get(row.subject_id)?.name ?? '');
    }
  }
  return matchesTableSearch(query, ...fields);
}
