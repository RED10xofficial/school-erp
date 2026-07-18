import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import {
  apiErrorMessage,
  rosterApi,
  type ClassWithDivisions,
  type LinkedContact,
  type StudentAdmin,
} from '../lib/roster-api';

type StudentsPageProps = {
  onLogout: () => void;
};

export function StudentsPage({ onLogout }: StudentsPageProps) {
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
    <AppShell onLogout={onLogout}>
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-semibold text-text">{t('roster.students.title')}</h1>
          <Button onClick={() => setShowCreate(true)}>{t('roster.students.add')}</Button>
        </div>
        {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}
        {loading ? (
          <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
        ) : students.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('roster.students.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-4">{t('roster.students.name')}</th>
                  <th className="py-2 pr-4">{t('roster.students.admission')}</th>
                  <th className="py-2 pr-4">{t('roster.students.primary')}</th>
                  <th className="py-2">{t('roster.students.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="border-b border-border">
                    <td className="py-3 pr-4 font-medium text-text">{s.name}</td>
                    <td className="py-3 pr-4">{s.admission_no}</td>
                    <td className="py-3 pr-4">
                      <span className="mr-2">{s.primary_guardian.display_name}</span>
                      <Badge tone={s.primary_guardian.link_status === 'frozen' ? 'warning' : 'default'}>
                        {s.primary_guardian.link_status}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-2">
                        <Button variant="ghost" onClick={() => setReassignId(s.id)}>
                          {t('roster.students.reassign')}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => void handleRevokePrimary(s.primary_guardian.link_id)}
                        >
                          {t('roster.students.revokePrimary')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {showCreate ? (
        <CreateStudentModal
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
        <ReassignPrimaryModal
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

function CreateStudentModal({
  classes,
  contacts,
  onClose,
  onCreated,
}: {
  classes: ClassWithDivisions[];
  contacts: LinkedContact[];
  onClose: () => void;
  onCreated: () => void;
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
    onCreated();
  }

  return (
    <Modal title={t('roster.students.add')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <Input label={t('roster.students.name')} value={name} onChange={(e) => setName(e.target.value)} required />
        <Input
          label={t('roster.students.admission')}
          value={admissionNo}
          onChange={(e) => setAdmissionNo(e.target.value)}
          required
        />
        <label className="flex flex-col gap-2 text-sm">
          <span className="font-medium text-text">{t('roster.students.class')}</span>
          <select
            className="min-h-[var(--spacing-touch)] rounded-md border-2 border-border bg-surface-elevated px-3"
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setDivisionId('');
            }}
            required
          >
            <option value="">{t('roster.select')}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.grade})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-sm">
          <span className="font-medium text-text">{t('roster.students.division')}</span>
          <select
            className="min-h-[var(--spacing-touch)] rounded-md border-2 border-border bg-surface-elevated px-3"
            value={divisionId}
            onChange={(e) => setDivisionId(e.target.value)}
            required
          >
            <option value="">{t('roster.select')}</option>
            {divisions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-2 border-0 p-0">
          <legend className="text-sm font-medium text-text">{t('roster.students.primaryGuardian')}</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              checked={guardianMode === 'existing'}
              onChange={() => setGuardianMode('existing')}
            />
            {t('roster.students.useExistingContact')}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" checked={guardianMode === 'new'} onChange={() => setGuardianMode('new')} />
            {t('roster.students.createContact')}
          </label>
        </fieldset>
        {guardianMode === 'existing' ? (
          <label className="flex flex-col gap-2 text-sm">
            <span className="font-medium text-text">{t('roster.students.contact')}</span>
            <select
              className="min-h-[var(--spacing-touch)] rounded-md border-2 border-border bg-surface-elevated px-3"
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              required
            >
              <option value="">{t('roster.select')}</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.display_name} ({c.email})
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <Input label={t('roster.contacts.displayName')} value={gName} onChange={(e) => setGName(e.target.value)} required />
            <Input label={t('roster.contacts.email')} type="email" value={gEmail} onChange={(e) => setGEmail(e.target.value)} required />
            <Input label={t('roster.contacts.password')} type="password" value={gPassword} onChange={(e) => setGPassword(e.target.value)} required />
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" disabled={submitting}>
            {t('roster.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReassignPrimaryModal({
  studentId,
  contacts,
  onClose,
  onDone,
}: {
  studentId: string;
  contacts: LinkedContact[];
  onClose: () => void;
  onDone: () => void;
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
    onDone();
  }

  return (
    <Modal title={t('roster.students.reassign')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void onSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <p className="text-sm text-muted-foreground">{t('roster.students.reassignHint')}</p>
        <label className="flex flex-col gap-2 text-sm">
          <span className="font-medium text-text">{t('roster.students.contact')}</span>
          <select
            className="min-h-[var(--spacing-touch)] rounded-md border-2 border-border bg-surface-elevated px-3"
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            required
          >
            <option value="">{t('roster.select')}</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.display_name}
              </option>
            ))}
          </select>
        </label>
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
