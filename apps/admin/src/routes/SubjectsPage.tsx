import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PageEmpty, PageHeader, PageLayout, PageSurface } from '../components/PageLayout';
import { SidePanel } from '../components/SidePanel';
import { apiErrorMessage, rosterApi, type Subject } from '../lib/roster-api';

type SubjectsPageProps = { user: MeUser; onLogout: () => void };

export function SubjectsPage({ user, onLogout }: SubjectsPageProps) {
  const { t } = useTranslation();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await rosterApi.listSubjects();
    if (!res.ok) {
      setError(t('roster.error.load'));
      setLoading(false);
      return;
    }
    setSubjects(res.body.items);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('roster.subjects.title')}
          subtitle={t('roster.subjects.subtitle')}
          action={<Button onClick={() => setShowCreate(true)}>{t('roster.subjects.add')}</Button>}
        />
        {error ? <ErrorState message={error} /> : null}
        {loading ? (
          <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
        ) : subjects.length === 0 ? (
          <PageEmpty
            message={t('roster.subjects.empty')}
            actionLabel={t('roster.subjects.add')}
            onAction={() => setShowCreate(true)}
          />
        ) : (
          <PageSurface className="p-4">
            <ul className="flex flex-wrap gap-2">
              {subjects.map((subject) => (
                <li key={subject.id} className="rounded-md bg-muted px-3 py-2 text-sm text-text">
                  {subject.name}
                </li>
              ))}
            </ul>
          </PageSurface>
        )}
      </PageLayout>

      {showCreate ? (
        <CreateSubjectPanel
          onClose={() => setShowCreate(false)}
          onCreated={async () => {
            setShowCreate(false);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}
    </AppShell>
  );
}

function CreateSubjectPanel({
  onClose,
  onCreated,
  onError,
}: {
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
    const res = await rosterApi.createSubject(name.trim());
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
    <SidePanel title={t('roster.subjects.add')} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <Input
          label={t('roster.classes.name')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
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
