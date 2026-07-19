import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PasswordInput } from '../components/PasswordInput';
import { DataTable, PageHeader, PageLayout, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiErrorMessage, rosterApi, type LinkedContact, type Teacher } from '../lib/roster-api';

type ContactsPageProps = { user: MeUser; onLogout: () => void };
type Tab = 'teachers' | 'contacts';

type AccountRow = {
  id: string;
  name: string;
  email: string;
  status: string;
  phone?: string;
};

export function ContactsPage({ user, onLogout }: ContactsPageProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('teachers');
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [contacts, setContacts] = useState<LinkedContact[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [te, lc] = await Promise.all([rosterApi.listTeachers(), rosterApi.listLinkedContacts()]);
    if (!te.ok || !lc.ok) {
      setError(t('roster.error.load'));
      setLoading(false);
      return;
    }
    setTeachers(te.body.items);
    setContacts(lc.body.items);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function deactivateTeacher(id: string) {
    const res = await rosterApi.deactivateTeacher(id);
    if (!res.ok) setError(apiErrorMessage(res.body, t('roster.error.action')));
    else await load();
  }

  async function deactivateContact(id: string) {
    const res = await rosterApi.deactivateLinkedContact(id);
    if (!res.ok) setError(apiErrorMessage(res.body, t('roster.error.action')));
    else await load();
  }

  const rows: AccountRow[] =
    tab === 'teachers'
      ? teachers.map((r) => ({ id: r.id, name: r.display_name, email: r.email, status: r.status }))
      : contacts.map((r) => ({
          id: r.id,
          name: r.display_name,
          email: r.email,
          status: r.status,
          phone: r.phone ?? undefined,
        }));

  const onDeactivate = tab === 'teachers' ? deactivateTeacher : deactivateContact;
  const columnCount = tab === 'contacts' ? 5 : 4;
  const emptyMessage =
    tab === 'teachers' ? t('roster.contacts.emptyTeachers') : t('roster.contacts.emptyLinked');
  const emptyActionLabel =
    tab === 'teachers' ? t('roster.contacts.addTeacher') : t('roster.contacts.addLinked');

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('roster.contacts.title')}
          subtitle={t('roster.contacts.subtitle')}
          action={
            <Button onClick={() => setShowCreate(true)}>
              {tab === 'teachers' ? t('roster.contacts.addTeacher') : t('roster.contacts.addLinked')}
            </Button>
          }
        />

        {error ? <ErrorState message={error} onRetry={load} /> : null}

        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} aria-label={t('roster.contacts.title')}>
          <TabsList>
            <TabsTrigger value="teachers">
              {t('roster.contacts.teachersTab')}
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">
                {teachers.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="contacts">
              {t('roster.contacts.linkedTab')}
              <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">
                {contacts.length}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <DataTable>
          <ContactsTableHead showPhone={tab === 'contacts'} />
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={columnCount} />
            ) : rows.length === 0 ? (
              <TableEmptyRow
                colSpan={columnCount}
                message={emptyMessage}
                actionLabel={emptyActionLabel}
                onAction={() => setShowCreate(true)}
              />
            ) : (
              rows.map((row) => (
                <AccountTableRow
                  key={row.id}
                  row={row}
                  showPhone={tab === 'contacts'}
                  onDeactivate={onDeactivate}
                />
              ))
            )}
          </tbody>
        </DataTable>
      </PageLayout>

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

function ContactsTableHead({ showPhone }: { showPhone: boolean }) {
  const { t } = useTranslation();

  return (
    <TableHead>
      <tr>
        <TableHeadCell>{t('roster.contacts.displayName')}</TableHeadCell>
        <TableHeadCell>{t('roster.contacts.email')}</TableHeadCell>
        {showPhone ? <TableHeadCell>{t('roster.contacts.phone')}</TableHeadCell> : null}
        <TableHeadCell>{t('roster.contacts.status')}</TableHeadCell>
        <TableHeadCell>{t('roster.students.actions')}</TableHeadCell>
      </tr>
    </TableHead>
  );
}

function AccountTableRow({
  row,
  showPhone,
  onDeactivate,
}: {
  row: AccountRow;
  showPhone: boolean;
  onDeactivate: (id: string) => void;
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
      <td className="px-4 py-3">
        <Badge tone={row.status === 'active' ? 'success' : 'muted'}>{row.status}</Badge>
      </td>
      <td className="px-4 py-3">
        {row.status === 'active' ? (
          <Button variant="ghost" onClick={() => void onDeactivate(row.id)}>
            {t('roster.contacts.deactivate')}
          </Button>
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
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const res =
      tab === 'teachers'
        ? await rosterApi.createTeacher({ email, display_name: displayName, password })
        : await rosterApi.createLinkedContact({
            email,
            display_name: displayName,
            password,
            phone: phone || undefined,
          });
    setSaving(false);
    if (!res.ok) {
      setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onCreated();
  }

  return (
    <SidePanel
      title={tab === 'teachers' ? t('roster.contacts.addTeacher') : t('roster.contacts.addLinked')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button
            type="submit"
            form="account-create-form"
            disabled={saving || !displayName.trim() || !email.trim() || !password}
          >
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="account-create-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <Input
          label={t('roster.contacts.displayName')}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          required
        />
        <Input
          label={t('roster.contacts.email')}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        {tab === 'contacts' ? (
          <Input label={t('roster.contacts.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} />
        ) : null}
        <PasswordInput
          label={t('roster.contacts.password')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </form>
    </SidePanel>
  );
}
