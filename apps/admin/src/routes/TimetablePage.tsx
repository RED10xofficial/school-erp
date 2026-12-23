import { useCallback, useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Modal } from '../components/Modal';
import { PageEmpty, PageHeader, PageLayout } from '../components/PageLayout';
import { Skeleton } from '@/components/ui/skeleton';
import type { MeUser } from '../lib/auth-api';
import { rosterApi } from '../lib/roster-api';
import { timetableApi, type DivisionTimetable, type TimetableSettings } from '../lib/timetable-api';
import { slotKey, TimetableGrid, type Lessons } from './TimetableGrid';
import { TimetablePeriodsPanel } from './TimetablePeriodsPanel';

type DivisionOption = { value: string; label: string };

const toLessons = (timetable: DivisionTimetable): Lessons =>
  Object.fromEntries(timetable.slots.map((s) => [slotKey(s.day, s.period_id), s.subject_id]));

/** F34 — the weekly timetable of each class. Teachers come from the teaching assignments. */
export function TimetablePage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t } = useTranslation();
  const [divisions, setDivisions] = useState<DivisionOption[] | null>(null);
  const [settings, setSettings] = useState<TimetableSettings | null>(null);
  const [divisionId, setDivisionId] = useState('');
  const [timetable, setTimetable] = useState<DivisionTimetable | null>(null);
  const [lessons, setLessons] = useState<Lessons>({});
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState<'load' | 'save' | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  /** A class chosen while there are unsaved changes. */
  const [nextDivision, setNextDivision] = useState<string | null>(null);

  const show = (next: DivisionTimetable) => {
    setTimetable(next);
    setLessons(toLessons(next));
    setChanged(false);
  };

  const loadPage = useCallback(async () => {
    setFailed(null);
    const [classes, periods] = await Promise.all([
      rosterApi.listClasses().catch(() => null),
      timetableApi.settings(),
    ]);
    if (!classes?.ok || !periods.ok) {
      setFailed('load');
      return;
    }
    const options = classes.body.items.flatMap((k) =>
      k.divisions.map((d) => ({ value: d.id, label: `${k.name} ${d.name}` })),
    );
    setDivisions(options);
    setSettings(periods.body);
    setDivisionId((current) => current || (options[0]?.value ?? ''));
  }, []);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const loadDivision = useCallback(async (id: string, isCurrent: () => boolean = () => true) => {
    setFailed(null);
    setTimetable(null);
    const res = await timetableApi.division(id);
    if (!isCurrent()) return;
    if (res.ok) show(res.body);
    else setFailed('load');
  }, []);

  useEffect(() => {
    if (!divisionId) return undefined;
    let current = true;
    void loadDivision(divisionId, () => current);
    return () => {
      current = false;
    };
  }, [divisionId, loadDivision]);

  useEffect(() => {
    if (!changed) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);

  function openDivision(id: string) {
    setNextDivision(null);
    setSaved(false);
    setChanged(false);
    setDivisionId(id);
  }

  function changeLesson(key: string, subjectId: string | null) {
    setLessons((prev) => {
      const next = { ...prev };
      if (subjectId) next[key] = subjectId;
      else delete next[key];
      return next;
    });
    setChanged(true);
    setSaved(false);
  }

  async function save() {
    if (!timetable) return;
    setSaving(true);
    setFailed(null);
    const slots = timetable.days.flatMap((day) =>
      timetable.periods.flatMap((period) => {
        const subject_id = lessons[slotKey(day, period.id)];
        return subject_id ? [{ day, period_id: period.id, subject_id }] : [];
      }),
    );
    const res = await timetableApi.saveDivision(divisionId, slots);
    setSaving(false);
    if (!res.ok) {
      setFailed('save');
      return;
    }
    show(res.body);
    setSaved(true);
  }

  /** Lessons being edited stay; only the rows and columns change. */
  function periodsSaved(next: TimetableSettings) {
    setPanelOpen(false);
    setSettings(next);
    setTimetable((current) => current && { ...current, ...next });
  }

  function content() {
    if (!divisions || !settings) return failed ? null : <Skeleton className="h-64 w-full" />;
    if (divisions.length === 0) return <PageEmpty message={t('admin.timetable.noClasses')} />;
    if (settings.periods.length === 0) {
      return (
        <PageEmpty
          message={t('admin.timetable.noPeriods')}
          actionLabel={t('admin.timetable.periods')}
          onAction={() => setPanelOpen(true)}
        />
      );
    }
    return (
      <>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <FieldSelect
            label={t('admin.timetable.class')}
            value={divisionId}
            onChange={(id) => (changed ? setNextDivision(id) : openDivision(id))}
            options={divisions}
            disabled={saving}
            className="sm:w-64"
          />
          <div className="flex items-center gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              {saved ? t('admin.timetable.saved') : changed ? t('admin.timetable.unsaved') : ''}
            </p>
            <Button onClick={() => void save()} disabled={saving || !changed}>
              {t('roster.save')}
            </Button>
          </div>
        </div>
        {timetable && timetable.subjects.length === 0 ? (
          <PageEmpty message={t('admin.timetable.noSubjects')} />
        ) : timetable ? (
          <TimetableGrid timetable={timetable} lessons={lessons} disabled={saving} onChange={changeLesson} />
        ) : failed ? null : (
          <Skeleton className="h-64 w-full" />
        )}
      </>
    );
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.timetable.title')}
          subtitle={t('admin.timetable.subtitle')}
          action={
            settings && settings.periods.length > 0 ? (
              <Button variant="secondary" onClick={() => setPanelOpen(true)}>
                <Clock className="mr-2 size-4" aria-hidden />
                {t('admin.timetable.periods')}
              </Button>
            ) : null
          }
        />
        {failed ? (
          <ErrorState
            message={t(`admin.timetable.error.${failed}`)}
            onRetry={
              failed === 'save' ? undefined : () => void (divisions ? loadDivision(divisionId) : loadPage())
            }
          />
        ) : null}
        {content()}
      </PageLayout>
      {panelOpen && settings ? (
        <TimetablePeriodsPanel settings={settings} onClose={() => setPanelOpen(false)} onSaved={periodsSaved} />
      ) : null}
      {nextDivision ? (
        <Modal title={t('admin.timetable.discard.title')} onClose={() => setNextDivision(null)}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p>{t('admin.timetable.discard.body')}</p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={() => setNextDivision(null)}>
                {t('admin.timetable.discard.back')}
              </Button>
              <Button onClick={() => openDivision(nextDivision)}>{t('admin.timetable.discard.confirm')}</Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </AppShell>
  );
}
