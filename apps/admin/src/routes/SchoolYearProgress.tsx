import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { PageSurface } from '../components/PageLayout';
import { schoolYearApi, type SchoolYear } from '../lib/school-year-api';

/** The server saves its place after every part, and storage takes one save per second. */
const PAUSE_MS = 1100;

/** Asks for part after part until every child has moved. Safe to stop and go on later. */
export function SchoolYearProgress({
  year,
  autoStart,
  onFinished,
}: {
  year: Extract<SchoolYear, { status: 'moving' | 'undoing' }>;
  autoStart: boolean;
  onFinished: () => void;
}) {
  const { t } = useTranslation();
  const [progress, setProgress] = useState(year.progress);
  const [state, setState] = useState<'idle' | 'running' | 'failed'>('idle');
  /** The loop that may go on. Only one at a time, and none after leaving the page. */
  const current = useRef<symbol | null>(null);
  const finished = useRef(onFinished);
  finished.current = onFinished;

  const run = useCallback(async () => {
    const me = Symbol('run');
    current.current = me;
    setState('running');
    while (current.current === me) {
      const res = await schoolYearApi.continue();
      if (current.current !== me) return;
      // Another page may have finished it already.
      if (!res.ok && res.body.error?.code !== 'CLOSED') return setState('failed');
      if (!res.ok || (res.body.status !== 'moving' && res.body.status !== 'undoing')) return finished.current();
      setProgress({ done: res.body.done, total: res.body.total });
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
  }, []);

  useEffect(() => {
    if (autoStart) void run();
    return () => {
      current.current = null;
    };
  }, [autoStart, run]);

  const { done, total } = progress;
  return (
    <PageSurface className="flex flex-col gap-4 p-5">
      <h2 className="text-base font-semibold text-text">{t(`admin.schoolYear.progress.${year.status}`)}</h2>
      <div
        role="progressbar"
        aria-label={t('admin.schoolYear.progress.label')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="h-3 overflow-hidden rounded-md bg-muted"
      >
        <div className="h-full bg-primary" style={{ width: `${(done / Math.max(total, 1)) * 100}%` }} />
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {t('admin.schoolYear.progress.count', { done, total })}
      </p>
      {state === 'failed' ? <ErrorState message={t('admin.schoolYear.progress.failed')} /> : null}
      {state === 'running' ? (
        <p className="text-sm text-muted-foreground">{t('admin.schoolYear.progress.stay')}</p>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">{t('admin.schoolYear.progress.stopped')}</p>
          <Button onClick={() => void run()}>{t('admin.schoolYear.progress.continue')}</Button>
        </div>
      )}
    </PageSurface>
  );
}
