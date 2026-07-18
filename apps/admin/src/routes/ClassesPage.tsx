import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import { apiErrorMessage, rosterApi, type ClassWithDivisions, type Subject } from '../lib/roster-api';

type ClassesPageProps = { onLogout: () => void };

export function ClassesPage({ onLogout }: ClassesPageProps) {
  const { t } = useTranslation();
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<'class' | 'division' | 'subject' | null>(null);
  const [divisionClassId, setDivisionClassId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [c, s] = await Promise.all([rosterApi.listClasses(), rosterApi.listSubjects()]);
    if (!c.ok || !s.ok) {
      setError(t('roster.error.load'));
      setLoading(false);
      return;
    }
    setClasses(c.body.items);
    setSubjects(s.body.items);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AppShell onLogout={onLogout}>
      <div className="flex flex-col gap-6">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-lg font-semibold text-text">{t('roster.classes.title')}</h1>
            <div className="flex gap-2">
              <Button onClick={() => setModal('class')}>{t('roster.classes.addClass')}</Button>
              <Button variant="ghost" onClick={() => setModal('subject')}>
                {t('roster.classes.addSubject')}
              </Button>
            </div>
          </div>
          {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}
          {loading ? (
            <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
          ) : classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('roster.classes.empty')}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {classes.map((klass) => (
                <li key={klass.id} className="rounded-md border border-border p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-text">
                      {klass.name} <span className="text-muted-foreground">({klass.grade})</span>
                    </p>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setDivisionClassId(klass.id);
                        setModal('division');
                      }}
                    >
                      {t('roster.classes.addDivision')}
                    </Button>
                  </div>
                  {klass.divisions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('roster.classes.noDivisions')}</p>
                  ) : (
                    <ul className="flex flex-wrap gap-2">
                      {klass.divisions.map((d) => (
                        <li key={d.id} className="rounded-md bg-muted px-2 py-1 text-sm">
                          {d.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold text-text">{t('roster.classes.subjects')}</h2>
          {subjects.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('roster.classes.noSubjects')}</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {subjects.map((s) => (
                <li key={s.id} className="rounded-md bg-muted px-2 py-1 text-sm">
                  {s.name}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {modal === 'class' ? (
        <SimpleNameGradeModal
          title={t('roster.classes.addClass')}
          onClose={() => setModal(null)}
          onSubmit={async (name, grade) => {
            const res = await rosterApi.createClass({ name, grade });
            if (!res.ok) {
              setError(apiErrorMessage(res.body, t('roster.error.action')));
              return false;
            }
            await load();
            return true;
          }}
        />
      ) : null}

      {modal === 'division' && divisionClassId ? (
        <SimpleNameModal
          title={t('roster.classes.addDivision')}
          onClose={() => {
            setModal(null);
            setDivisionClassId(null);
          }}
          onSubmit={async (name) => {
            const res = await rosterApi.createDivision(divisionClassId, name);
            if (!res.ok) {
              setError(apiErrorMessage(res.body, t('roster.error.action')));
              return false;
            }
            await load();
            return true;
          }}
        />
      ) : null}

      {modal === 'subject' ? (
        <SimpleNameModal
          title={t('roster.classes.addSubject')}
          onClose={() => setModal(null)}
          onSubmit={async (name) => {
            const res = await rosterApi.createSubject(name);
            if (!res.ok) {
              setError(apiErrorMessage(res.body, t('roster.error.action')));
              return false;
            }
            await load();
            return true;
          }}
        />
      ) : null}
    </AppShell>
  );
}

function SimpleNameModal({
  title,
  onClose,
  onSubmit,
}: {
  title: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onSubmit(name);
    if (ok) onClose();
    else setFormError(t('roster.error.action'));
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <Input label={t('roster.classes.name')} value={name} onChange={(e) => setName(e.target.value)} required />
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

function SimpleNameGradeModal({
  title,
  onClose,
  onSubmit,
}: {
  title: string;
  onClose: () => void;
  onSubmit: (name: string, grade: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onSubmit(name, grade);
    if (ok) onClose();
    else setFormError(t('roster.error.action'));
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {formError ? <ErrorState message={formError} /> : null}
        <Input label={t('roster.classes.name')} value={name} onChange={(e) => setName(e.target.value)} required />
        <Input label={t('roster.classes.grade')} value={grade} onChange={(e) => setGrade(e.target.value)} required />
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
