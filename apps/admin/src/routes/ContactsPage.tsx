import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, KeyRound, QrCode, UserX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { GeneratedPasswordField } from '../components/GeneratedPasswordField';
import { Input } from '../components/Input';
import { DataTable, PageHeader, PageLayout, SortableTableHeadCell, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { TableSearch } from '../components/TableSearch';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTableSort } from '../hooks/useTableSort';
import { useTablePagination, DEFAULT_TABLE_PAGE_SIZE } from '../hooks/useTablePagination';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { isValidEmail } from '../lib/form-validation';
import { matchesTableSearch } from '../lib/table-search';
import { sortTableRows, type SortDirection } from '../lib/table-sort';
import { LinkedStudentsCell } from '../components/LinkedStudentsCell';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { TablePagination } from '../components/TablePagination';
import { apiErrorMessage, rosterApi, type Admin, type LinkedContact, type Teacher } from '../lib/roster-api';
import { JoinSlipsPanel } from './JoinSlipsPanel';
import { ResetPasswordPanel } from './ResetPasswordPanel';
import { TeacherHandoverPanel } from './TeacherHandoverPanel';

type ContactsPageProps = { user: MeUser; onLogout: () => void };
type Tab = 'parents' | 'teachers' | 'admins';
type ContactSortKey = 'name' | 'email' | 'phone' | 'students' | 'status';

type AccountRow = {
  id: string;
  name: string;
  email: string;
  status: string;
  phone?: string;
  linkedStudentNames?: string[];
};

const TAB_CONFIG: Record<
  Tab,
  {
    showPhone: boolean;
    emptyKey: 'roster.contacts.emptyParents' | 'roster.contacts.emptyTeachers' | 'roster.contacts.emptyAdmins';
    addKey: 'roster.contacts.addParent' | 'roster.contacts.addTeacher' | 'roster.contacts.addAdmin';
    tabKey: 'roster.contacts.parentsTab' | 'roster.contacts.teachersTab' | 'roster.contacts.adminsTab';
  }
> = {
  parents: {
    showPhone: true,
    emptyKey: 'roster.contacts.emptyParents',
    addKey: 'roster.contacts.addParent',
    tabKey: 'roster.contacts.parentsTab',
  },
  teachers: {
    showPhone: false,
    emptyKey: 'roster.contacts.emptyTeachers',
    addKey: 'roster.contacts.addTeacher',
    tabKey: 'roster.contacts.teachersTab',
  },
  admins: {
    showPhone: false,
    emptyKey: 'roster.contacts.emptyAdmins',
    addKey: 'roster.contacts.addAdmin',
    tabKey: 'roster.contacts.adminsTab',
  },
};

export function ContactsPage({ user, onLogout }: ContactsPageProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('teachers');
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [parents, setParents] = useState<LinkedContact[]>([]);
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showSlips, setShowSlips] = useState(false);
  const [handover, setHandover] = useState<{ id: string; name: string; mode: 'deactivate' | 'handover' } | null>(
    null,
  );
  const [resetTarget, setResetTarget] = useState<{ id: string; name: string; kind: 'teacher' | 'parent' } | null>(
    null,
  );
  const [search, setSearch] = useState('');
  const { sortKey, sortDirection, toggleSort, resetSort } = useTableSort<ContactSortKey>('name');

  useEffect(() => {
    setSearch('');
    resetSort();
  }, [resetSort, tab]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [te, pa, ad] = await Promise.all([
      rosterApi.listTeachers(),
      rosterApi.listLinkedContacts(),
      rosterApi.listAdmins(),
    ]);
    if (!te.ok || !pa.ok || !ad.ok) {
      setError(t('roster.error.load'));
      setLoading(false);
      return;
    }
    setTeachers(te.body.items);
    setParents(pa.body.items);
    setAdmins(ad.body.items);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Teachers go through the handover panel so their classes and parent chats get a new owner. */
  function deactivateTeacher(id: string) {
    const teacher = teachers.find((row) => row.id === id);
    if (teacher) setHandover({ id, name: teacher.display_name, mode: 'deactivate' });
  }

  async function deactivateParent(id: string) {
    const res = await rosterApi.deactivateLinkedContact(id);
    if (!res.ok) setError(apiErrorMessage(res.body, t('roster.error.action')));
    else await load();
  }

  async function deactivateAdmin(id: string) {
    const res = await rosterApi.deactivateAdmin(id);
    if (!res.ok) setError(apiErrorMessage(res.body, t('roster.error.action')));
    else await load();
  }

  const tabConfig = TAB_CONFIG[tab];
  const counts = { parents: parents.length, teachers: teachers.length, admins: admins.length };

  const rows: AccountRow[] =
    tab === 'teachers'
      ? teachers.map((r) => ({ id: r.id, name: r.display_name, email: r.email, status: r.status }))
      : tab === 'parents'
        ? parents.map((r) => ({
            id: r.id,
            name: r.display_name,
            email: r.email,
            status: r.status,
            phone: r.phone ?? undefined,
            linkedStudentNames: r.linked_student_names ?? [],
          }))
        : admins.map((r) => ({ id: r.id, name: r.display_name, email: r.email, status: r.status }));

  const filteredRows = useMemo(() => {
    if (tab === 'teachers') {
      return rows.filter((row) => matchesTableSearch(search, row.name));
    }
    if (tab === 'parents') {
      return rows.filter((row) => {
        const parent = parents.find((p) => p.id === row.id);
        return matchesTableSearch(
          search,
          row.name,
          row.email,
          row.phone,
          ...(parent?.linked_student_names ?? []),
        );
      });
    }
    return rows.filter((row) => matchesTableSearch(search, row.name, row.email));
  }, [parents, rows, search, tab]);

  const sortedRows = useMemo(
    () =>
      sortTableRows(filteredRows, sortKey, sortDirection, (row, key) => {
        switch (key as ContactSortKey) {
          case 'email':
            return row.email;
          case 'phone':
            return row.phone ?? '';
          case 'students':
            return (row.linkedStudentNames ?? []).join(', ');
          case 'status':
            return row.status;
          case 'name':
          default:
            return row.name;
        }
      }),
    [filteredRows, sortDirection, sortKey],
  );

  const pagination = useTablePagination(sortedRows, DEFAULT_TABLE_PAGE_SIZE, search, sortKey, sortDirection, tab);

  const searchPlaceholderKey =
    tab === 'parents'
      ? 'roster.contacts.searchPlaceholderParents'
      : tab === 'teachers'
        ? 'roster.contacts.searchPlaceholderTeachers'
        : 'roster.contacts.searchPlaceholderAdmins';

  const onDeactivate =
    tab === 'teachers' ? deactivateTeacher : tab === 'parents' ? deactivateParent : deactivateAdmin;
  const showStudents = tab === 'parents';
  const columnCount = (tabConfig.showPhone ? 5 : 4) + (showStudents ? 1 : 0);

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('roster.contacts.title')}
          subtitle={t('roster.contacts.subtitle')}
          action={
            <div className="flex flex-wrap gap-3">
              {tab === 'parents' ? (
                <Button variant="secondary" onClick={() => setShowSlips(true)}>
                  <QrCode className="mr-2 size-4" aria-hidden />
                  {t('admin.join.action')}
                </Button>
              ) : null}
              <Button onClick={() => setShowCreate(true)}>{t(tabConfig.addKey)}</Button>
            </div>
          }
        />

        {error ? <ErrorState message={error} onRetry={load} /> : null}

        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} aria-label={t('roster.contacts.title')}>
          <TabsList>
            {(['parents', 'teachers', 'admins'] as const).map((key) => (
              <TabsTrigger key={key} value={key}>
                {t(TAB_CONFIG[key].tabKey)}
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">
                  {counts[key]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {!loading && rows.length > 0 ? (
          <TableSearch
            value={search}
            onChange={setSearch}
            label={t('roster.table.searchLabel')}
            placeholder={t(searchPlaceholderKey)}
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
          <ContactsTableHead
            showPhone={tabConfig.showPhone}
            showStudents={showStudents}
            sortKey={sortKey}
            sortDirection={sortDirection}
            onSort={toggleSort}
          />
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={columnCount} />
            ) : rows.length === 0 ? (
              <TableEmptyRow
                colSpan={columnCount}
                message={t(tabConfig.emptyKey)}
                actionLabel={t(tabConfig.addKey)}
                onAction={() => setShowCreate(true)}
              />
            ) : filteredRows.length === 0 ? (
              <TableEmptyRow colSpan={columnCount} message={t('roster.table.noMatches')} />
            ) : (
              pagination.pageItems.map((row) => (
                <AccountTableRow
                  key={row.id}
                  row={row}
                  showPhone={tabConfig.showPhone}
                  showStudents={showStudents}
                  onDeactivate={onDeactivate}
                  onResetPassword={
                    tab === 'admins'
                      ? undefined
                      : (id) =>
                          setResetTarget({ id, name: row.name, kind: tab === 'teachers' ? 'teacher' : 'parent' })
                  }
                  onHandOver={
                    tab === 'teachers'
                      ? (id) => setHandover({ id, name: row.name, mode: 'handover' })
                      : undefined
                  }
                />
              ))
            )}
          </tbody>
        </DataTable>
      </PageLayout>

      {handover ? (
        <TeacherHandoverPanel
          teacher={handover}
          mode={handover.mode}
          teachers={teachers}
          onClose={() => setHandover(null)}
          onDone={async () => {
            setHandover(null);
            await load();
          }}
        />
      ) : null}

      {resetTarget ? <ResetPasswordPanel account={resetTarget} onClose={() => setResetTarget(null)} /> : null}

      {showSlips ? <JoinSlipsPanel onClose={() => setShowSlips(false)} /> : null}

      {showCreate ? (
        <CreateAccountPanel
          tab={tab}
          onClose={() => setShowCreate(false)}
          onCreated={async () => {
            setShowCreate(false);
            await load();
          }}
        />
      ) : null}
    </AppShell>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function ContactsTableHead({
  showPhone,
  showStudents,
  sortKey,
  sortDirection,
  onSort,
}: {
  showPhone: boolean;
  showStudents: boolean;
  sortKey: ContactSortKey;
  sortDirection: SortDirection;
  onSort: (key: ContactSortKey) => void;
}) {
  const { t } = useTranslation();

  return (
    <TableHead>
      <tr>
        <SortableTableHeadCell
          label={t('roster.contacts.displayName')}
          sortKey="name"
          activeSortKey={sortKey}
          sortDirection={sortDirection}
          onSort={(key) => onSort(key as ContactSortKey)}
        />
        <SortableTableHeadCell
          label={t('roster.contacts.email')}
          sortKey="email"
          activeSortKey={sortKey}
          sortDirection={sortDirection}
          onSort={(key) => onSort(key as ContactSortKey)}
        />
        {showPhone ? (
          <SortableTableHeadCell
            label={t('roster.contacts.phone')}
            sortKey="phone"
            activeSortKey={sortKey}
            sortDirection={sortDirection}
            onSort={(key) => onSort(key as ContactSortKey)}
          />
        ) : null}
        {showStudents ? (
          <SortableTableHeadCell
            label={t('roster.contacts.linkedStudents')}
            sortKey="students"
            activeSortKey={sortKey}
            sortDirection={sortDirection}
            onSort={(key) => onSort(key as ContactSortKey)}
          />
        ) : null}
        <SortableTableHeadCell
          label={t('roster.contacts.status')}
          sortKey="status"
          activeSortKey={sortKey}
          sortDirection={sortDirection}
          onSort={(key) => onSort(key as ContactSortKey)}
        />
        <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
      </tr>
    </TableHead>
  );
}

function AccountTableRow({
  row,
  showPhone,
  showStudents,
  onDeactivate,
  onResetPassword,
  onHandOver,
}: {
  row: AccountRow;
  showPhone: boolean;
  showStudents: boolean;
  onDeactivate: (id: string) => void;
  /** Teachers and parents only: set a new one-time password for someone locked out. */
  onResetPassword?: (id: string) => void;
  /** Teachers only: move an inactive teacher's leftover classes and chats to someone else. */
  onHandOver?: (id: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <tr>
      <td className="px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
            aria-hidden
          >
            {initials(row.name)}
          </span>
          <span className="break-words font-medium text-text">{row.name}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-muted-foreground">{row.email}</td>
      {showPhone ? (
        <td className="px-4 py-3 text-muted-foreground">{row.phone ?? '—'}</td>
      ) : null}
      {showStudents ? (
        <td className="px-4 py-3">
          <LinkedStudentsCell names={row.linkedStudentNames ?? []} />
        </td>
      ) : null}
      <td className="px-4 py-3">
        <Badge tone={row.status === 'active' ? 'success' : 'muted'}>{row.status}</Badge>
      </td>
      <td className="px-4 py-3 text-center">
        {row.status === 'active' ? (
          <TableRowActionsMenu
            triggerLabel={t('roster.table.openActionsFor', { name: row.name })}
            triggerTitle={t('roster.table.openActions')}
            actions={[
              ...(onResetPassword
                ? [
                    {
                      id: 'reset-password',
                      label: t('roster.resetPassword.action'),
                      icon: KeyRound,
                      onSelect: () => onResetPassword(row.id),
                    },
                  ]
                : []),
              {
                id: 'deactivate',
                label: t('roster.contacts.deactivate'),
                icon: UserX,
                destructive: true,
                onSelect: () => void onDeactivate(row.id),
              },
            ]}
          />
        ) : onHandOver ? (
          <TableRowActionsMenu
            triggerLabel={t('roster.table.openActionsFor', { name: row.name })}
            triggerTitle={t('roster.table.openActions')}
            actions={[
              {
                id: 'handover',
                label: t('roster.handover.action'),
                icon: ArrowRightLeft,
                onSelect: () => onHandOver(row.id),
              },
            ]}
          />
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}

function CreateAccountPanel({
  tab,
  onClose,
  onCreated,
}: {
  tab: Tab;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const addKey = TAB_CONFIG[tab].addKey;
  const requiredMessage = t('form.validation.required');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const emailValue = email.trim();
    const ok = validation.validateFields([
      { key: 'displayName', value: displayName, message: requiredMessage },
      {
        key: 'email',
        value: emailValue,
        message: emailValue ? t('form.validation.emailInvalid') : requiredMessage,
        test: (value) => Boolean(value.trim()) && isValidEmail(value),
      },
      { key: 'password', value: password, message: t('auth.validation.passwordRequired') },
    ]);
    if (!ok) return;

    setSaving(true);
    const payload = { email: emailValue, display_name: displayName.trim(), password };
    const res =
      tab === 'teachers'
        ? await rosterApi.createTeacher(payload)
        : tab === 'parents'
          ? await rosterApi.createLinkedContact({ ...payload, phone: phone || undefined })
          : await rosterApi.createAdmin(payload);
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onCreated();
  }

  function touchField(field: 'displayName' | 'email' | 'password') {
    if (validation.isInvalid(field)) validation.clearField(field);
    if (validation.formError) validation.clearFormError();
  }

  return (
    <SidePanel
      title={t(addKey)}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="account-create-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="account-create-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          label={t('roster.contacts.displayName')}
          placeholder={t('roster.contacts.placeholderDisplayName')}
          value={displayName}
          onChange={(e) => {
            setDisplayName(e.target.value);
            touchField('displayName');
          }}
          error={validation.fieldError('displayName')}
          highlighted={validation.isHighlighted('displayName')}
          shakeKey={validation.shakeKey('displayName')}
          required
        />
        <Input
          label={t('roster.contacts.email')}
          type="email"
          placeholder={t('roster.contacts.placeholderEmail')}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            touchField('email');
          }}
          error={validation.fieldError('email')}
          highlighted={validation.isHighlighted('email')}
          shakeKey={validation.shakeKey('email')}
          required
        />
        {tab === 'parents' ? (
          <Input
            label={t('roster.contacts.phone')}
            placeholder={t('roster.contacts.placeholderPhone')}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        ) : null}
        <GeneratedPasswordField
          label={t('roster.contacts.password')}
          placeholder={t('roster.contacts.placeholderPassword')}
          value={password}
          onChange={(next) => {
            setPassword(next);
            touchField('password');
          }}
          error={validation.fieldError('password')}
          highlighted={validation.isHighlighted('password')}
          shakeKey={validation.shakeKey('password')}
          required
        />
      </form>
    </SidePanel>
  );
}
