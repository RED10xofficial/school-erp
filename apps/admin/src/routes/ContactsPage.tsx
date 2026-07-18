import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PasswordInput } from '../components/PasswordInput';
import { PageEmpty, PageHeader, PageLayout } from '../components/PageLayout';
import { SidePanel } from '../components/SidePanel';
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

        {error ? <ErrorState message={error} /> : null}

        <nav
          className="flex gap-6 border-b border-border"
          role="tablist"
          aria-label={t('roster.contacts.title')}
        >
          <TabButton
            active={tab === 'teachers'}
            onClick={() => setTab('teachers')}
            label={t('roster.contacts.teachersTab')}
            count={teachers.length}
          />
          <TabButton
            active={tab === 'contacts'}
            onClick={() => setTab('contacts')}
            label={t('roster.contacts.linkedTab')}
            count={contacts.length}
          />
        </nav>

        {loading ? (
          <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
        ) : rows.length === 0 ? (
          <PageEmpty
            message={tab === 'teachers' ? t('roster.contacts.emptyTeachers') : t('roster.contacts.emptyLinked')}
            actionLabel={tab === 'teachers' ? t('roster.contacts.addTeacher') : t('roster.contacts.addLinked')}
            onAction={() => setShowCreate(true)}
          />
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border bg-surface-elevated">
            {rows.map((row) => (
              <AccountListItem key={row.id} row={row} onDeactivate={onDeactivate} />
            ))}
          </ul>
        )}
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

function TabButton({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={[
        '-mb-px border-b-2 pb-3 text-sm font-medium transition-colors',
        active ? 'border-primary text-text' : 'border-transparent text-muted-foreground hover:text-text',
      ].join(' ')}
    >
      {label}
      <span className="ml-2 rounded-md bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">
        {count}
      </span>
    </button>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function AccountListItem({
  row,
  onDeactivate,
}: {
  row: AccountRow;
  onDeactivate: (id: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <li className="flex flex-wrap items-center justify-between gap-4 px-4 py-4">
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
          aria-hidden
        >
          {initials(row.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium text-text">{row.name}</p>
          <p className="truncate text-sm text-muted-foreground">{row.email}</p>
          {row.phone ? <p className="truncate text-sm text-muted-foreground">{row.phone}</p> : null}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Badge tone={row.status === 'inactive' ? 'muted' : 'default'}>{row.status}</Badge>
        {row.status === 'active' ? (
          <Button variant="ghost" onClick={() => void onDeactivate(row.id)}>
            {t('roster.contacts.deactivate')}
          </Button>
        ) : null}
      </div>
    </li>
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
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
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
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" disabled={saving || !displayName.trim() || !email.trim() || !password}>
            {t('roster.save')}
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}
