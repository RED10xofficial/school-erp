import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { Skeleton } from '../components/ui/skeleton';
import { formatInr } from '../lib/fees-api';
import { schoolYearApi, yearError, type LooseEnd, type MovePreview, type SchoolYearDraft } from '../lib/school-year-api';
import { SchoolYearCounts } from './SchoolYearCounts';

/** Everything the plan would do. The move starts here, once the office says it has checked it. */
export function SchoolYearPreviewPanel({
  year,
  onClose,
  onStarted,
}: {
  year: SchoolYearDraft;
  onClose: () => void;
  onStarted: () => void;
}) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<MovePreview | null>(null);
  /** Null while loading, false when it could not be read. */
  const [looseEnds, setLooseEnds] = useState<LooseEnd[] | null | false>(null);
  const [checked, setChecked] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await schoolYearApi.preview();
    if (!res.ok) return setError(t('admin.schoolYear.error.load'));
    setPreview(res.body);
    setLooseEnds(res.body.leaving > 0 ? ((await schoolYearApi.looseEnds()) ?? false) : []);
  }, [t]);
  useEffect(() => void load(), [load]);

  async function start() {
    if (!preview) return;
    setStarting(true);
    const res = await schoolYearApi.start(preview);
    setStarting(false);
    if (res.ok) return onStarted();
    setError(t(yearError(res.body.error?.code)));
    setChecked(false);
    void load();
  }

  const ready = preview !== null && preview.problems.length === 0;
  return (
    <SidePanel
      title={t('admin.schoolYear.preview.title')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-4">
          {error ? <ErrorState message={error} /> : null}
          {ready ? (
            <label className="flex items-start gap-3 text-sm text-text">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-primary"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
              />
              {t('admin.schoolYear.preview.checked', { year: year.to_year })}
            </label>
          ) : null}
          <SidePanelFooter>
            <Button variant="ghost" onClick={onClose}>
              {t('admin.schoolYear.preview.back')}
            </Button>
            {ready ? (
              <Button disabled={!checked || starting} onClick={() => void start()}>
                {t('admin.schoolYear.preview.start')}
              </Button>
            ) : null}
          </SidePanelFooter>
        </div>
      }
    >
      {preview === null ? (
        error ? null : <Skeleton className="h-64 w-full" />
      ) : (
        <div className="flex flex-col gap-8">
          {preview.problems.length > 0 ? (
            <section className="flex flex-col gap-3 rounded-md border border-error/40 bg-error-muted p-4 text-sm text-error" role="alert">
              <h3 className="font-semibold">{t('admin.schoolYear.preview.problems')}</h3>
              <ul className="flex list-disc flex-col gap-2 pl-5">
                {preview.problems.map(({ code, names }) => (
                  <li key={code}>{t(`admin.schoolYear.problem.${code}`, { names: names.join(', ') })}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="flex flex-col gap-3">
            <SchoolYearCounts counts={preview} />
            <p className="text-sm text-muted-foreground">
              {t('admin.schoolYear.preview.teachers', { count: preview.teacher_changes })}
            </p>
          </section>
          <section className="flex flex-col gap-3">
            <h3 className="font-semibold text-text">{t('admin.schoolYear.preview.classes')}</h3>
            <table className="w-full text-sm tabular-nums">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2 font-medium">{t('admin.schoolYear.class')}</th>
                  <th className="py-2 text-right font-medium">{t('admin.schoolYear.preview.now')}</th>
                  <th className="py-2 text-right font-medium">{t('admin.schoolYear.preview.after')}</th>
                </tr>
              </thead>
              <tbody>
                {preview.classes.map((c) => (
                  <tr key={c.label} className="border-t border-border">
                    <td className="py-2 text-text">{c.label}</td>
                    <td className="py-2 text-right">{c.now}</td>
                    <td className="py-2 text-right font-medium text-text">{c.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {preview.leaving > 0 ? (
            <section className="flex flex-col gap-3">
              <h3 className="font-semibold text-text">{t('admin.schoolYear.preview.leaving')}</h3>
              <p className="text-sm text-muted-foreground">{t('admin.schoolYear.preview.leavingHint')}</p>
              {looseEnds === null ? <Skeleton className="h-8 w-full" /> : null}
              {looseEnds === false ? <ErrorState message={t('admin.schoolYear.preview.looseFailed')} /> : null}
              {looseEnds && looseEnds.length > 0 ? (
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-text">
                  {looseEnds.map((row) => (
                    <li key={row.student_id}>
                      {row.name}:{' '}
                      {[
                        row.unpaid_paise > 0 ? t('admin.schoolYear.preview.unpaid', { amount: formatInr(row.unpaid_paise) }) : '',
                        row.bus ? t('admin.schoolYear.preview.bus') : '',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </li>
                  ))}
                </ul>
              ) : null}
              {looseEnds && looseEnds.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('admin.schoolYear.preview.noLoose')}</p>
              ) : null}
            </section>
          ) : null}
          <section className="flex flex-col gap-3">
            <h3 className="font-semibold text-text">{t('admin.schoolYear.preview.stays')}</h3>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-muted-foreground">
              {(['records', 'chats', 'undo'] as const).map((key) => (
                <li key={key}>{t(`admin.schoolYear.preview.${key}`)}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </SidePanel>
  );
}
