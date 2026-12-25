import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { ErrorState } from '../components/ErrorState';
import { PageHeader, PageLayout } from '../components/PageLayout';
import { Skeleton } from '../components/ui/skeleton';
import type { MeUser } from '../lib/auth-api';
import { schoolYearApi, type SchoolYear } from '../lib/school-year-api';
import { SchoolYearDone } from './SchoolYearDone';
import { SchoolYearPlan } from './SchoolYearPlan';
import { SchoolYearProgress } from './SchoolYearProgress';

/** F41 — moves every child to the class of the next school year. */
export function SchoolYearPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t } = useTranslation();
  const [year, setYear] = useState<SchoolYear | null>(null);
  const [failed, setFailed] = useState(false);
  /** Started on this page just now, so it goes on by itself. */
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    const res = await schoolYearApi.view();
    if (res.ok) setYear(res.body);
    setFailed(!res.ok);
  }, []);
  useEffect(() => void load(), [load]);

  const started = () => {
    setRunning(true);
    void load();
  };

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={year ? t('admin.schoolYear.titleYear', { year: year.to_year }) : t('admin.schoolYear.title')}
          subtitle={t('admin.schoolYear.subtitle')}
        />
        {failed ? <ErrorState message={t('admin.schoolYear.error.load')} onRetry={() => void load()} /> : null}
        {year === null ? (
          failed ? null : <Skeleton className="h-64 w-full" />
        ) : year.status === 'draft' ? (
          <SchoolYearPlan key={year.to_year} year={year} onStarted={started} />
        ) : year.status === 'done' ? (
          <SchoolYearDone year={year} onUndo={started} />
        ) : (
          <SchoolYearProgress
            key={year.status}
            year={year}
            autoStart={running}
            onFinished={() => {
              setRunning(false);
              void load();
            }}
          />
        )}
      </PageLayout>
    </AppShell>
  );
}
