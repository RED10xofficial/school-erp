import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Palette, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import {
  DataTable,
  PageHeader,
  PageLayout,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { reportCardsApi, type ReportClass, type ReportSettings, type ReportStatus } from '../lib/exam-plans-api';
import { examsApi } from '../lib/exams-api';
import { OtherGradesPanel } from './OtherGradesPanel';
import { ReportSettingsPanel } from './ReportSettingsPanel';

const COLUMNS = 4;

export const REPORT_TONES: Record<ReportStatus, 'muted' | 'warning' | 'success'> = {
  none: 'muted',
  draft: 'warning',
  approved: 'success',
};

/** F37 — report cards of one exam: how far each class is, the school's name and who approves. */
export function ReportCardsPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t } = useTranslation();
  const { examId = '' } = useParams();
  const [examName, setExamName] = useState('');
  const [classes, setClasses] = useState<ReportClass[] | null>(null);
  const [settings, setSettings] = useState<ReportSettings | null>(null);
  const [error, setError] = useState<'load' | 'NOT_FOUND' | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [gradesOpen, setGradesOpen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const [list, config, exams] = await Promise.all([
      reportCardsApi.classes(examId),
      reportCardsApi.settings(),
      examsApi.list().catch(() => null),
    ]);
    if (!list.ok || !config.ok) {
      setError(!list.ok && list.status === 404 ? 'NOT_FOUND' : 'load');
      return;
    }
    setClasses(list.body.data);
    setSettings(config.body);
    setExamName((exams?.ok && exams.body.data.find((e) => e.id === examId)?.name) || '');
  }, [examId]);

  useEffect(() => {
    void load();
  }, [load]);

  const principal = settings?.accounts.find((a) => a.user_id === settings.principal_user_id);

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <Link
          to="/admin/exams"
          className="inline-flex w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('admin.exams.title')}
        </Link>
        <PageHeader
          title={examName ? t('admin.reportCards.titleFor', { exam: examName }) : t('admin.reportCards.title')}
          subtitle={t('admin.reportCards.subtitle')}
          action={
            settings ? (
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => setGradesOpen(true)}>
                  <Palette className="mr-2 size-4" aria-hidden />
                  {t('admin.otherGrades.title')}
                </Button>
                <Button variant="secondary" onClick={() => setPanelOpen(true)}>
                  <Settings className="mr-2 size-4" aria-hidden />
                  {t('admin.reportCards.settings')}
                </Button>
              </div>
            ) : null
          }
        />
        {error ? (
          <ErrorState
            message={t(`admin.reportCards.error.${error}`)}
            onRetry={error === 'load' ? () => void load() : undefined}
          />
        ) : null}
        {settings ? (
          <p className="text-sm text-text">
            {principal
              ? t('admin.reportCards.principalIs', { name: principal.name })
              : t('admin.reportCards.noPrincipal')}
          </p>
        ) : null}
        <DataTable>
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.timetable.class')}</TableHeadCell>
              <TableHeadCell>{t('admin.reportCards.status')}</TableHeadCell>
              <TableHeadCell>{t('admin.reportCards.cards')}</TableHeadCell>
              <TableHeadCell>{t('admin.reportCards.missing')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {classes === null ? (
              error ? null : <TableSkeletonRows columns={COLUMNS} rows={4} />
            ) : classes.length === 0 ? (
              <TableEmptyRow colSpan={COLUMNS} message={t('admin.timetable.noClasses')} />
            ) : (
              classes.map((row) => (
                <tr key={row.division_id}>
                  <td className="px-4 py-3">
                    <Link
                      to={`/admin/exams/${examId}/report-cards/${row.division_id}`}
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {row.class_label}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={REPORT_TONES[row.status]}>{t(`admin.reportCards.status.${row.status}`)}</Badge>
                  </td>
                  <td className="px-4 py-3 text-text tabular-nums">{row.status === 'none' ? '–' : row.cards}</td>
                  <td className="px-4 py-3 text-text tabular-nums">{row.status === 'none' ? '–' : row.incomplete}</td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
      </PageLayout>
      {gradesOpen ? <OtherGradesPanel onClose={() => setGradesOpen(false)} /> : null}
      {panelOpen && settings ? (
        <ReportSettingsPanel
          settings={settings}
          onClose={() => setPanelOpen(false)}
          onSaved={(next) => {
            setSettings(next);
            setPanelOpen(false);
          }}
        />
      ) : null}
    </AppShell>
  );
}
