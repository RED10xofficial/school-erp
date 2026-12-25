import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { PageSurface } from '../components/PageLayout';
import { SidePanelFooter } from '../components/SidePanel';
import { meetingDate } from '../lib/meetings-api';
import { schoolYearApi, yearError, type SchoolYear } from '../lib/school-year-api';
import { SchoolYearCounts } from './SchoolYearCounts';

const NEXT_STEPS = [
  { key: 'timetable', to: '/admin/timetable' },
  { key: 'classes', to: '/admin/classes' },
  { key: 'exams', to: '/admin/exams' },
  { key: 'import', to: '/admin/import' },
] as const;

export function SchoolYearDone({
  year,
  onUndo,
}: {
  year: Extract<SchoolYear, { status: 'done' }>;
  onUndo: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { finished } = year;

  async function undo() {
    setBusy(true);
    const res = await schoolYearApi.undo();
    setBusy(false);
    setAsking(false);
    if (res.ok) return onUndo();
    setError(t(yearError(res.body.error?.code)));
  }

  return (
    <div className="flex flex-col gap-6">
      {error ? <ErrorState message={error} /> : null}
      <PageSurface className="flex flex-col gap-5 p-5">
        <h2 className="text-base font-semibold text-text">
          {t('admin.schoolYear.done.title', { year: year.to_year, date: meetingDate(finished.at.slice(0, 10), i18n.language) })}
        </h2>
        <SchoolYearCounts counts={finished} />
      </PageSurface>
      <PageSurface className="flex flex-col gap-3 p-5">
        <h2 className="text-base font-semibold text-text">{t('admin.schoolYear.done.next')}</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
          {NEXT_STEPS.map(({ key, to }) => (
            <li key={key}>
              <Link to={to} className="text-primary hover:underline">
                {t(`admin.schoolYear.done.step.${key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </PageSurface>
      <PageSurface className="flex flex-col items-start gap-3 p-5">
        <h2 className="text-base font-semibold text-text">{t('admin.schoolYear.undo.title')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('admin.schoolYear.undo.hint', { date: meetingDate(finished.undo_until, i18n.language) })}
        </p>
        <Button variant="secondary" onClick={() => setAsking(true)}>
          {t('admin.schoolYear.undo.action')}
        </Button>
      </PageSurface>
      {asking ? (
        <Modal title={t('admin.schoolYear.undo.confirm')} onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-5">
            <p className="text-sm text-muted-foreground">{t('admin.schoolYear.undo.confirmHint', { year: year.from_year })}</p>
            <SidePanelFooter>
              <Button variant="ghost" onClick={() => setAsking(false)}>
                {t('roster.cancel')}
              </Button>
              <Button disabled={busy} onClick={() => void undo()}>
                {t('admin.schoolYear.undo.action')}
              </Button>
            </SidePanelFooter>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
