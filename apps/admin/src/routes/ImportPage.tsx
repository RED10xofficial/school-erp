import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorState } from '../components/ErrorState';
import { PageHeader, PageLayout } from '../components/PageLayout';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useRosterImport } from '../hooks/useRosterImport';
import type { MeUser } from '../lib/auth-api';
import type { ImportKind } from '../lib/import-api';
import { ImportGuide } from './ImportGuide';
import { ImportReviewTable } from './ImportReviewTable';

const KINDS: ImportKind[] = ['students', 'teachers'];

type ImportPageProps = {
  user: MeUser;
  onLogout: () => void;
};

export function ImportPage({ user, onLogout }: ImportPageProps) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ImportKind>('students');
  const run = useRosterImport(kind);
  const { file, results } = run;
  const saving = run.phase === 'saving';
  const started = results.size > 0 || saving;

  const tally = { ready: 0, exists: 0, error: 0 };
  for (const check of file?.checks.values() ?? []) tally[check.status] += 1;
  const savedCount = run.readyCount - run.pendingCount;

  /** Starting over drops passwords that were not downloaded, so ask first. */
  function startOver(next: ImportKind = kind) {
    if (run.unsaved && !window.confirm(t('admin.import.confirmLeave'))) return;
    run.reset();
    setKind(next);
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.import.title')} subtitle={t('admin.import.subtitle')} />
        <Tabs value={kind} onValueChange={(value) => startOver(value as ImportKind)}>
          <TabsList aria-label={t('admin.import.title')}>
            {KINDS.map((key) => (
              <TabsTrigger key={key} value={key} disabled={run.phase !== 'idle'}>
                {t(`admin.import.tab.${key}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {run.requestFailed ? (
          <ErrorState
            message={t(started ? 'admin.import.error.save' : 'admin.import.error.check')}
          />
        ) : null}

        {!file ? (
          <ImportGuide
            kind={kind}
            checking={run.phase === 'checking'}
            fileError={run.fileError}
            onPick={(picked) => void run.chooseFile(picked)}
          />
        ) : (
          <>
            <Card className="flex flex-col gap-4">
              <div className="flex flex-col gap-1" aria-live="polite">
                <h2 className="text-base font-semibold text-text">{file.name}</h2>
                <p className="text-sm text-text">
                  {started
                    ? t('admin.import.progress', { done: savedCount, total: run.readyCount })
                    : t('admin.import.summary', tally)}
                </p>
                {!started && tally.error > 0 ? (
                  <p className="max-w-prose text-sm text-muted-foreground">
                    {t('admin.import.errorsHint')}
                  </p>
                ) : null}
                {file.ignoredColumns.length > 0 ? (
                  <p className="text-sm text-warning">
                    {t('admin.import.ignoredColumns', { columns: file.ignoredColumns.join(', ') })}
                  </p>
                ) : null}
                {saving ? (
                  <p className="text-sm text-muted-foreground">{t('admin.import.keepOpen')}</p>
                ) : null}
              </div>
              {run.newAccountCount > 0 && !saving ? (
                <div className="flex max-w-prose flex-col items-start gap-3 rounded-md bg-warning-muted p-4 text-sm text-text">
                  <p>{t('admin.import.signIns', { count: run.newAccountCount })}</p>
                  <Button
                    onClick={() =>
                      run.downloadSignIns(
                        [
                          'name',
                          'email',
                          'password',
                          ...(kind === 'students' ? ['children'] : []),
                        ].map((h) => t(`admin.import.signInFile.${h}`))
                      )
                    }
                  >
                    {t('admin.import.downloadSignIns')}
                  </Button>
                  {run.downloaded ? <p role="status">{t('admin.import.downloaded')}</p> : null}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-3">
                {run.pendingCount > 0 ? (
                  <Button disabled={saving} onClick={() => void run.save()}>
                    {saving
                      ? t('admin.import.saving')
                      : started
                        ? t('admin.import.continue')
                        : t(`admin.import.save.${kind}`, { count: run.pendingCount })}
                  </Button>
                ) : null}
                <Button variant="ghost" disabled={saving} onClick={() => startOver()}>
                  {t('admin.import.another')}
                </Button>
              </div>
            </Card>
            <ImportReviewTable kind={kind} file={file} results={results} />
          </>
        )}
      </PageLayout>
    </AppShell>
  );
}
