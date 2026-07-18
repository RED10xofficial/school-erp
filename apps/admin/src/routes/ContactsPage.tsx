import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import { apiErrorMessage, rosterApi, type LinkedContact, type Teacher } from '../lib/roster-api';

type ContactsPageProps = { onLogout: () => void };

type Tab = 'teachers' | 'contacts';

export function ContactsPage({ onLogout }: ContactsPageProps) {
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

  return (
    <AppShell onLogout={onLogout}>
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-semibold text-text">{t('roster.contacts.title')}</h1>
          <Button onClick={() => setShowCreate(true)}>{t('roster.contacts.add')}</Button>
        </div>
        <div className="mb-4 flex gap-2">
          <Button variant={tab === 'teachers' ? 'primary' : 'ghost'} onClick={() => setTab('teachers')}>
            {t('roster.contacts.teachersTab')}
          </Button>
          <Button variant={tab === 'contacts' ? 'primary' : 'ghost'} onClick={() => setTab('contacts')}>
            {t('roster.contacts.linkedTab')}
          </Button>
        </div>
        {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}
        {loading ? (
          <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
        ) : tab === 'teachers' ? (
          <AccountTable
            rows={teachers.map((r) => ({ id: r.id, name: r.display_name, email: r.email, status: r.status }))}
            onDeactivate={deactivateTeacher}
          />
        ) : (
          <AccountTable
            rows={contacts.map((r) => ({
              id: r.id,
              name: r.display_name,
              email: r.email,
              status: r.status,
              phone: r.phone ?? undefined,
            }))}
            onDeactivate={deactivateContact}
          />
        )}
      </Card>

      {showCreate ? (
        <CreateAccountModal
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

function AccountTable({
  rows,
  onDeactivate,
}: {
  rows: { id: string; name: string; email: string; status: string; phone?: string }[];
  onDeactivate: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{t('roster.contacts.empty')}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-muted-foreground">
            <th className="py-2 pr-4">{t('roster.contacts.displayName')}</th>
            <th className="py-2 pr-4">{t('roster.contacts.email')}</th>
            <th className="py-2 pr-4">{t('roster.contacts.status')}</th>
            <th className="py-2">{t('roster.students.actions')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border">
              <td className="py-3 pr-4">{r.name}</td>
              <td className="py-3 pr-4">{r.email}</td>
              <td className="py-3 pr-4">
                <Badge tone={r.status === 'inactive' ? 'muted' : 'default'}>{r.status}</Badge>
              </td>
              <td className="py-3">
                {r.status === 'active' ? (
                  <Button variant="ghost" onClick={() => onDeactivate(r.id)}>
                    {t('roster.contacts.deactivate')}
                  </Button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CreateAccountModal({
  tab,
  onClose,
  onCreated,
}: {
  tab: Tab;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { t } = useTranslation();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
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
    if (!res.ok) {
      setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    onCreated();
  }

  return (
    <Modal
      title={tab === 'teachers' ? t('roster.contacts.addTeacher') : t('roster.contacts.addLinked')}
      onClose={onClose}
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <Input label={t('roster.contacts.displayName')} value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
        <Input label={t('roster.contacts.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {tab === 'contacts' ? (
          <Input label={t('roster.contacts.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} />
        ) : null}
        <Input label={t('roster.contacts.password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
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
