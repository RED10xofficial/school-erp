import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PageEmpty, PageHeader, PageLayout } from '../components/PageLayout';
import { PasswordInput } from '../components/PasswordInput';
import { SidePanel } from '../components/SidePanel';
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

export function StudentsPage({ user, onLogout }: StudentsPageProps) {
  const { t } = useTranslation();
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [contacts, setContacts] = useState<LinkedContact[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [reassignId, setReassignId] = useState<string | null>(null);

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
      <PageLayout wide>
        <PageHeader
          title={t('roster.students.title')}
          subtitle={t('roster.students.subtitle')}
          action={<Button onClick={() => setShowCreate(true)}>{t('roster.students.add')}</Button>}
        />
        {error ? <ErrorState message={error} /> : null}
        {loading ? (
          <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
        ) : students.length === 0 ? (
          <PageEmpty
            message={t('roster.students.empty')}
            actionLabel={t('roster.students.add')}
            onAction={() => setShowCreate(true)}
          />
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border bg-surface-elevated">
            {students.map((student) => (
              <li key={student.id} className="flex flex-wrap items-start justify-between gap-4 px-4 py-4">
                <div className="min-w-0">
                  <p className="font-medium text-text">{student.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {t('roster.students.admission')}: {student.admission_no}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t('roster.students.primary')}: {student.primary_guardian.display_name}{' '}
                    <Badge tone={student.primary_guardian.link_status === 'frozen' ? 'warning' : 'default'}>
                      {student.primary_guardian.link_status}
                    </Badge>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" onClick={() => setReassignId(student.id)}>
                    {t('roster.students.reassign')}
                  </Button>
                  <Button variant="ghost" onClick={() => void handleRevokePrimary(student.primary_guardian.link_id)}>
                    {t('roster.students.revokePrimary')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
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

function FieldSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const inputId = label.replace(/\s+/g, '-').toLowerCase();
  return (
    <label htmlFor={inputId} className="flex flex-col gap-2 text-sm">
      <span className="font-medium text-text">{label}</span>
      <select
        id={inputId}
        className="min-h-[var(--spacing-touch)] rounded-md border-2 border-border bg-surface-elevated px-3 text-base text-text"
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
  const [name, setName] = useState('');
  const [admissionNo, setAdmissionNo] = useState('');
  const [classId, setClassId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [guardianMode, setGuardianMode] = useState<'existing' | 'new'>('existing');
  const [contactId, setContactId] = useState('');
  const [gEmail, setGEmail] = useState('');
  const [gName, setGName] = useState('');
  const [gPassword, setGPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const divisions = useMemo(
    () => classes.find((c) => c.id === classId)?.divisions ?? [],
    [classes, classId],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const primary_guardian =
      guardianMode === 'existing'
        ? { linked_contact_id: contactId }
        : {
            create_linked_contact: {
              email: gEmail,
              display_name: gName,
              password: gPassword,
            },
          };
    const res = await rosterApi.createStudent({
      name,
      admission_no: admissionNo,
      class_id: classId,
      division_id: divisionId,
      primary_guardian,
    });
    setSubmitting(false);
    if (!res.ok) {
      setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onCreated();
  }

  return (
    <SidePanel title={t('roster.students.add')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <Input label={t('roster.students.name')} value={name} onChange={(e) => setName(e.target.value)} required />
        <Input
          label={t('roster.students.admission')}
          value={admissionNo}
          onChange={(e) => setAdmissionNo(e.target.value)}
          required
        />
        <FieldSelect
          label={t('roster.students.class')}
          value={classId}
          onChange={(v) => {
            setClassId(v);
            setDivisionId('');
          }}
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.grade})
            </option>
          ))}
        </FieldSelect>
        <FieldSelect label={t('roster.students.division')} value={divisionId} onChange={setDivisionId}>
          {divisions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </FieldSelect>
        <fieldset className="flex flex-col gap-2 border-0 p-0">
          <legend className="text-sm font-medium text-text">{t('roster.students.primaryGuardian')}</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" checked={guardianMode === 'existing'} onChange={() => setGuardianMode('existing')} />
            {t('roster.students.useExistingContact')}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" checked={guardianMode === 'new'} onChange={() => setGuardianMode('new')} />
            {t('roster.students.createContact')}
          </label>
        </fieldset>
        {guardianMode === 'existing' ? (
          <FieldSelect label={t('roster.students.contact')} value={contactId} onChange={setContactId}>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.display_name} ({c.email})
              </option>
            ))}
          </FieldSelect>
        ) : (
          <>
            <Input label={t('roster.contacts.displayName')} value={gName} onChange={(e) => setGName(e.target.value)} required />
            <Input label={t('roster.contacts.email')} type="email" value={gEmail} onChange={(e) => setGEmail(e.target.value)} required />
            <PasswordInput label={t('roster.contacts.password')} value={gPassword} onChange={(e) => setGPassword(e.target.value)} required />
          </>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" disabled={submitting}>
            {t('roster.save')}
          </Button>
        </div>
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
  const [contactId, setContactId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!window.confirm(t('roster.students.confirmReassign'))) return;
    const res = await rosterApi.reassignPrimary(studentId, contactId);
    if (!res.ok) {
      setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onDone();
  }

  return (
    <SidePanel title={t('roster.students.reassign')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <p className="text-sm text-muted-foreground">{t('roster.students.reassignHint')}</p>
        <FieldSelect label={t('roster.students.contact')} value={contactId} onChange={setContactId}>
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.display_name}
            </option>
          ))}
        </FieldSelect>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit">{t('roster.save')}</Button>
        </div>
      </form>
    </SidePanel>
  );
}
