import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { UserRoundCog, UserX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { DataTable, PageHeader, PageLayout, SortableTableHeadCell, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { TableSearch } from '../components/TableSearch';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { TablePagination } from '../components/TablePagination';
import { GeneratedPasswordField } from '../components/GeneratedPasswordField';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useTableSort } from '../hooks/useTableSort';
import { useTablePagination, DEFAULT_TABLE_PAGE_SIZE } from '../hooks/useTablePagination';
import { useValidatedForm, type FieldValidationRule } from '../hooks/useValidatedForm';
import { isValidEmail } from '../lib/form-validation';
import { matchesTableSearch } from '../lib/table-search';
import { sortTableRows } from '../lib/table-sort';
import {
  apiErrorMessage,
  rosterApi,
  type ClassWithDivisions,
  type LinkedContact,
  type StudentAdmin,
} from '../lib/roster-api';

type StudentsPageProps = {
  user: MeUser;
  onLogout: () => void;
};

type StudentSortKey = 'name' | 'admission' | 'class' | 'primary';

type StudentGroupBy = 'none' | 'class' | 'parent';

type StudentDisplayRow =
  | { kind: 'group'; key: string; label: string; count: number }
  | { kind: 'student'; student: StudentAdmin };

function studentSortValue(
  student: StudentAdmin,
  key: StudentSortKey,
  classDivisionByStudentId: Map<string, string>,
): string {
  switch (key) {
    case 'admission':
      return student.admission_no;
    case 'class':
      return classDivisionByStudentId.get(student.id) ?? '';
    case 'primary':
      return student.primary_guardian.display_name;
    case 'name':
    default:
      return student.name;
  }
}

function buildStudentDisplayRows(
  students: StudentAdmin[],
  groupBy: StudentGroupBy,
  classDivisionByStudentId: Map<string, string>,
  sortKey: StudentSortKey,
  sortDirection: 'asc' | 'desc',
): StudentDisplayRow[] {
  if (groupBy === 'none') {
    const sorted = sortTableRows(students, sortKey, sortDirection, (student, key) =>
      studentSortValue(student, key as StudentSortKey, classDivisionByStudentId),
    );
    return sorted.map((student) => ({ kind: 'student', student }));
  }

  const buckets = new Map<string, { label: string; students: StudentAdmin[] }>();
  for (const student of students) {
    const key =
      groupBy === 'class'
        ? `${student.class_id}:${student.division_id}`
        : student.primary_guardian.linked_contact_id;
    const label =
      groupBy === 'class'
        ? classDivisionByStudentId.get(student.id) ?? '—'
        : student.primary_guardian.display_name;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.students.push(student);
    } else {
      buckets.set(key, { label, students: [student] });
    }
  }

  const rows: StudentDisplayRow[] = [];
  for (const [key, bucket] of [...buckets.entries()].sort((a, b) =>
    a[1].label.localeCompare(b[1].label, undefined, { sensitivity: 'base' }),
  )) {
    const sortedInGroup = sortTableRows(bucket.students, sortKey, sortDirection, (student, sortColumn) =>
      studentSortValue(student, sortColumn as StudentSortKey, classDivisionByStudentId),
    );
    rows.push({ kind: 'group', key, label: bucket.label, count: sortedInGroup.length });
    for (const student of sortedInGroup) {
      rows.push({ kind: 'student', student });
    }
  }
  return rows;
}

function classDivisionLabel(
  classes: ClassWithDivisions[],
  classId: string,
  divisionId: string,
): string {
  const klass = classes.find((row) => row.id === classId);
  const division = klass?.divisions.find((row) => row.id === divisionId);
  if (!klass || !division) return '—';
  return `${klass.name} · ${division.name}`;
}

export function StudentsPage({ user, onLogout }: StudentsPageProps) {
  const { t } = useTranslation();
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [contacts, setContacts] = useState<LinkedContact[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [reassignId, setReassignId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [groupBy, setGroupBy] = useState<StudentGroupBy>('none');
  const { sortKey, sortDirection, toggleSort } = useTableSort<StudentSortKey>('name');

  const classDivisionByStudentId = useMemo(() => {
    const map = new Map<string, string>();
    for (const student of students) {
      map.set(
        student.id,
        classDivisionLabel(classes, student.class_id, student.division_id),
      );
    }
    return map;
  }, [classes, students]);

  const filteredStudents = useMemo(() => {
    return students.filter((student) =>
      matchesTableSearch(
        search,
        student.name,
        student.admission_no,
        classDivisionByStudentId.get(student.id),
        student.primary_guardian.display_name,
      ),
    );
  }, [classDivisionByStudentId, search, students]);

  const displayRows = useMemo(
    () =>
      buildStudentDisplayRows(
        filteredStudents,
        groupBy,
        classDivisionByStudentId,
        sortKey,
        sortDirection,
      ),
    [classDivisionByStudentId, filteredStudents, groupBy, sortDirection, sortKey],
  );

  const pagination = useTablePagination(
    displayRows,
    DEFAULT_TABLE_PAGE_SIZE,
    search,
    sortKey,
    sortDirection,
    groupBy,
  );

  const showClassColumn = groupBy !== 'class';
  const showPrimaryColumn = groupBy !== 'parent';
  const columnCount = 3 + (showClassColumn ? 1 : 0) + (showPrimaryColumn ? 1 : 0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [s, c, lc] = await Promise.all([
      rosterApi.listStudents(),
      rosterApi.listClasses(),
      rosterApi.listLinkedContacts(),
    ]);
    if (!s.ok || !c.ok || !lc.ok) {
      setError(t('roster.error.load'));
      setLoading(false);
      return;
    }
    setStudents(s.body.items);
    setClasses(c.body.items);
    setContacts(lc.body.items);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRevokePrimary(linkId: string) {
    if (!window.confirm(t('roster.students.confirmRevokePrimary'))) return;
    const res = await rosterApi.revokePrimary(linkId);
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
          title={t('roster.students.title')}
          subtitle={t('roster.students.subtitle')}
          action={<Button onClick={() => setShowCreate(true)}>{t('roster.students.add')}</Button>}
        />
        {error ? <ErrorState message={error} onRetry={load} /> : null}
        {!loading && students.length > 0 ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <TableSearch
                value={search}
                onChange={setSearch}
                label={t('roster.table.searchLabel')}
                placeholder={t('roster.students.searchPlaceholder')}
              />
            </div>
            <FieldSelect
              label={t('roster.table.groupBy')}
              value={groupBy}
              onChange={(value) => setGroupBy(value as StudentGroupBy)}
              required={false}
              className="sm:w-52"
            >
              <FieldSelectItem value="none">{t('roster.table.groupByNone')}</FieldSelectItem>
              <FieldSelectItem value="class">{t('roster.students.class')}</FieldSelectItem>
              <FieldSelectItem value="parent">{t('roster.students.primary')}</FieldSelectItem>
            </FieldSelect>
          </div>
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
              <SortableTableHeadCell
                label={t('roster.students.name')}
                sortKey="name"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={(key) => toggleSort(key as StudentSortKey)}
              />
              <SortableTableHeadCell
                label={t('roster.students.admission')}
                sortKey="admission"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={(key) => toggleSort(key as StudentSortKey)}
              />
              {showClassColumn ? (
                <SortableTableHeadCell
                  label={t('roster.students.class')}
                  sortKey="class"
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={(key) => toggleSort(key as StudentSortKey)}
                />
              ) : null}
              {showPrimaryColumn ? (
                <SortableTableHeadCell
                  label={t('roster.students.primary')}
                  sortKey="primary"
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={(key) => toggleSort(key as StudentSortKey)}
                />
              ) : null}
              <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={columnCount} />
            ) : students.length === 0 ? (
              <TableEmptyRow
                colSpan={columnCount}
                message={t('roster.students.empty')}
                actionLabel={t('roster.students.add')}
                onAction={() => setShowCreate(true)}
              />
            ) : filteredStudents.length === 0 ? (
              <TableEmptyRow colSpan={columnCount} message={t('roster.table.noMatches')} />
            ) : (
              pagination.pageItems.map((row) =>
                row.kind === 'group' ? (
                  <tr key={`group-${row.key}`} className="bg-surface-sunken">
                    <td colSpan={columnCount} className="px-4 py-2 font-semibold text-text">
                      {row.label}
                      <span className="ml-2 font-normal text-muted-foreground">
                        {t('roster.table.groupCount', { count: row.count })}
                      </span>
                    </td>
                  </tr>
                ) : (
                  <tr key={row.student.id}>
                    <td className="px-4 py-3 font-medium text-text">{row.student.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{row.student.admission_no}</td>
                    {showClassColumn ? (
                      <td className="px-4 py-3 text-muted-foreground">
                        {classDivisionByStudentId.get(row.student.id)}
                      </td>
                    ) : null}
                    {showPrimaryColumn ? (
                      <td className="px-4 py-3 text-muted-foreground">
                        {row.student.primary_guardian.display_name}{' '}
                        <Badge
                          tone={
                            row.student.primary_guardian.link_status === 'frozen'
                              ? 'blocked'
                              : row.student.primary_guardian.link_status === 'linked'
                                ? 'success'
                                : 'muted'
                          }
                        >
                          {row.student.primary_guardian.link_status}
                        </Badge>
                      </td>
                    ) : null}
                    <td className="px-4 py-3 text-center">
                      <TableRowActionsMenu
                        triggerLabel={t('roster.table.openActionsFor', { name: row.student.name })}
                        triggerTitle={t('roster.table.openActions')}
                        actions={[
                          {
                            id: 'reassign',
                            label: t('roster.students.reassign'),
                            icon: UserRoundCog,
                            onSelect: () => setReassignId(row.student.id),
                          },
                          {
                            id: 'revoke',
                            label: t('roster.students.revokePrimary'),
                            icon: UserX,
                            destructive: true,
                            onSelect: () =>
                              void handleRevokePrimary(row.student.primary_guardian.link_id),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ),
              )
            )}
          </tbody>
        </DataTable>
      </PageLayout>

      {showCreate ? (
        <CreateStudentPanel
          classes={classes}
          contacts={contacts}
          onClose={() => setShowCreate(false)}
          onCreated={async () => {
            setShowCreate(false);
            await load();
          }}
        />
      ) : null}

      {reassignId ? (
        <ReassignPrimaryPanel
          studentId={reassignId}
          contacts={contacts}
          onClose={() => setReassignId(null)}
          onDone={async () => {
            setReassignId(null);
            await load();
          }}
        />
      ) : null}
    </AppShell>
  );
}

function CreateStudentPanel({
  classes,
  contacts,
  onClose,
  onCreated,
}: {
  classes: ClassWithDivisions[];
  contacts: LinkedContact[];
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [name, setName] = useState('');
  const [admissionNo, setAdmissionNo] = useState('');
  const [classId, setClassId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [guardianMode, setGuardianMode] = useState<'existing' | 'new'>('existing');
  const [contactId, setContactId] = useState('');
  const [gEmail, setGEmail] = useState('');
  const [gName, setGName] = useState('');
  const [gPassword, setGPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const requiredMessage = t('form.validation.required');

  const divisions = useMemo(
    () => classes.find((c) => c.id === classId)?.divisions ?? [],
    [classes, classId],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const rules: FieldValidationRule[] = [
      { key: 'name', value: name, message: requiredMessage },
      { key: 'admissionNo', value: admissionNo, message: requiredMessage },
      { key: 'classId', value: classId, message: requiredMessage },
      { key: 'divisionId', value: divisionId, message: requiredMessage },
    ];
    if (guardianMode === 'existing') {
      rules.push({ key: 'contactId', value: contactId, message: requiredMessage });
    } else {
      rules.push({ key: 'gName', value: gName, message: requiredMessage });
      const emailValue = gEmail.trim();
      rules.push({
        key: 'gEmail',
        value: emailValue,
        message: emailValue ? t('form.validation.emailInvalid') : requiredMessage,
        test: (value) => Boolean(value.trim()) && isValidEmail(value),
      });
      rules.push({
        key: 'gPassword',
        value: gPassword,
        message: t('auth.validation.passwordRequired'),
      });
    }
    if (!validation.validateFields(rules)) return;

    setSubmitting(true);
    const primary_guardian =
      guardianMode === 'existing'
        ? { linked_contact_id: contactId }
        : {
            create_linked_contact: {
              email: gEmail.trim(),
              display_name: gName.trim(),
              password: gPassword,
            },
          };
    const res = await rosterApi.createStudent({
      name: name.trim(),
      admission_no: admissionNo.trim(),
      class_id: classId,
      division_id: divisionId,
      primary_guardian,
    });
    setSubmitting(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onCreated();
  }

  function touchField(field: string) {
    if (validation.isInvalid(field)) validation.clearField(field);
    if (validation.formError) validation.clearFormError();
  }

  return (
    <SidePanel
      title={t('roster.students.add')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="student-create-form" disabled={submitting}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="student-create-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          label={t('roster.students.name')}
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
        <Input
          label={t('roster.students.admission')}
          value={admissionNo}
          onChange={(e) => {
            setAdmissionNo(e.target.value);
            touchField('admissionNo');
          }}
          error={validation.fieldError('admissionNo')}
          highlighted={validation.isHighlighted('admissionNo')}
          shakeKey={validation.shakeKey('admissionNo')}
          required
        />
        <FieldSelect
          label={t('roster.students.class')}
          value={classId}
          onChange={(v) => {
            setClassId(v);
            setDivisionId('');
            touchField('classId');
            touchField('divisionId');
          }}
          error={validation.fieldError('classId')}
          highlighted={validation.isHighlighted('classId')}
          shakeKey={validation.shakeKey('classId')}
        >
          {classes.map((c) => (
            <FieldSelectItem key={c.id} value={c.id}>
              {c.name} ({c.grade})
            </FieldSelectItem>
          ))}
        </FieldSelect>
        <FieldSelect
          label={t('roster.students.division')}
          value={divisionId}
          onChange={(v) => {
            setDivisionId(v);
            touchField('divisionId');
          }}
          error={validation.fieldError('divisionId')}
          highlighted={validation.isHighlighted('divisionId')}
          shakeKey={validation.shakeKey('divisionId')}
        >
          {divisions.map((d) => (
            <FieldSelectItem key={d.id} value={d.id}>
              {d.name}
            </FieldSelectItem>
          ))}
        </FieldSelect>
        <fieldset className="flex flex-col gap-2 border-0 p-0">
          <legend className="text-sm font-medium text-text">{t('roster.students.primaryGuardian')}</legend>
          <RadioGroup value={guardianMode} onValueChange={(value) => setGuardianMode(value as 'existing' | 'new')}>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="existing" id="guardian-existing" />
              <Label htmlFor="guardian-existing" className="font-normal">
                {t('roster.students.useExistingContact')}
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="new" id="guardian-new" />
              <Label htmlFor="guardian-new" className="font-normal">
                {t('roster.students.createContact')}
              </Label>
            </div>
          </RadioGroup>
        </fieldset>
        {guardianMode === 'existing' ? (
          <FieldSelect
            label={t('roster.students.contact')}
            value={contactId}
            onChange={(v) => {
              setContactId(v);
              touchField('contactId');
            }}
            error={validation.fieldError('contactId')}
            highlighted={validation.isHighlighted('contactId')}
            shakeKey={validation.shakeKey('contactId')}
          >
            {contacts.map((c) => (
              <FieldSelectItem key={c.id} value={c.id}>
                {c.display_name} ({c.email})
              </FieldSelectItem>
            ))}
          </FieldSelect>
        ) : (
          <>
            <Input
              label={t('roster.contacts.displayName')}
              placeholder={t('roster.contacts.placeholderDisplayName')}
              value={gName}
              onChange={(e) => {
                setGName(e.target.value);
                touchField('gName');
              }}
              error={validation.fieldError('gName')}
              highlighted={validation.isHighlighted('gName')}
              shakeKey={validation.shakeKey('gName')}
              required
            />
            <Input
              label={t('roster.contacts.email')}
              type="email"
              placeholder={t('roster.contacts.placeholderEmail')}
              value={gEmail}
              onChange={(e) => {
                setGEmail(e.target.value);
                touchField('gEmail');
              }}
              error={validation.fieldError('gEmail')}
              highlighted={validation.isHighlighted('gEmail')}
              shakeKey={validation.shakeKey('gEmail')}
              required
            />
            <GeneratedPasswordField
              label={t('roster.contacts.password')}
              placeholder={t('roster.contacts.placeholderPassword')}
              value={gPassword}
              onChange={(next) => {
                setGPassword(next);
                touchField('gPassword');
              }}
              error={validation.fieldError('gPassword')}
              highlighted={validation.isHighlighted('gPassword')}
              shakeKey={validation.shakeKey('gPassword')}
              required
            />
          </>
        )}
      </form>
    </SidePanel>
  );
}

function ReassignPrimaryPanel({
  studentId,
  contacts,
  onClose,
  onDone,
}: {
  studentId: string;
  contacts: LinkedContact[];
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [contactId, setContactId] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (
      !validation.validateFields([
        { key: 'contactId', value: contactId, message: t('form.validation.required') },
      ])
    ) {
      return;
    }
    if (!window.confirm(t('roster.students.confirmReassign'))) return;
    const res = await rosterApi.reassignPrimary(studentId, contactId);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onDone();
  }

  return (
    <SidePanel
      title={t('roster.students.reassign')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="student-reassign-form">
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="student-reassign-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-muted-foreground">{t('roster.students.reassignHint')}</p>
        <FieldSelect
          label={t('roster.students.contact')}
          value={contactId}
          onChange={(v) => {
            setContactId(v);
            if (validation.isInvalid('contactId')) validation.clearField('contactId');
            if (validation.formError) validation.clearFormError();
          }}
          error={validation.fieldError('contactId')}
          highlighted={validation.isHighlighted('contactId')}
          shakeKey={validation.shakeKey('contactId')}
        >
          {contacts.map((c) => (
            <FieldSelectItem key={c.id} value={c.id}>
              {c.display_name}
            </FieldSelectItem>
          ))}
        </FieldSelect>
      </form>
    </SidePanel>
  );
}
