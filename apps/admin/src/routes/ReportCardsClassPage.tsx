import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { DataTable, PageEmpty, PageHeader, PageLayout, TableHead, TableHeadCell } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { reportCardsApi, type ReportCards } from '../lib/exam-plans-api';
import { printHtml } from '../lib/print-html';
import { REPORT_TONES } from './ReportCardsPage';

const KNOWN_ERRORS = ['NO_MARKS', 'APPROVED', 'CHANGED', 'NOT_PRINCIPAL', 'NOT_FOUND'];

/** F37 — the report cards of one class: prepare, check, approve and print. */
export function ReportCardsClassPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t, i18n } = useTranslation();
  const { examId = '', divisionId = '' } = useParams();
  const [view, setView] = useState<ReportCards | null>(null);
  const [isPrincipal, setIsPrincipal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<'approve' | 'withdraw' | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [res, settings] = await Promise.all([reportCardsApi.cards(examId, divisionId), reportCardsApi.settings()]);
    if (res.ok && settings.ok) {
      setView(res.body);
      setIsPrincipal(settings.body.is_principal);
      return true;
    }
    setError(!res.ok && res.status === 404 ? 'NOT_FOUND' : 'load');
    return false;
  }, [examId, divisionId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(call: () => ReturnType<typeof reportCardsApi.prepare>) {
    setBusy(true);
    setError(null);
    const res = await call();
    if (res.ok) {
      setView(res.body);
    } else {
      const code = res.body.error?.code ?? '';
      // Show what changed meanwhile, with the reason.
      if (await load()) setError(KNOWN_ERRORS.includes(code) ? code : 'save');
    }
    setAsking(null);
    setBusy(false);
  }

  async function print(studentId?: string) {
    setBusy(true);
    setError(null);
    const res = await reportCardsApi.page(examId, divisionId, i18n.language, studentId);
    setBusy(false);
    if (res.ok) printHtml(res.body.html);
    else setError('print');
  }

  const hasGrades = view?.cards.some((card) => card.grades?.length);
  const time = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <Link
          to={`/admin/exams/${examId}/report-cards`}
          className="inline-flex w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('admin.reportCards.title')}
        </Link>
        {error ? (
          <ErrorState
            message={t(`admin.reportCards.error.${error}`)}
            onRetry={error === 'load' ? () => (setError(null), void load()) : undefined}
          />
        ) : null}
        {view ? (
          <>
            <PageHeader
              title={`${view.class_label}, ${view.exam_name}`}
              subtitle={
                view.approved_at
                  ? t('admin.reportCards.approvedBy', { name: view.approved_by_name, time: time(view.approved_at) })
                  : view.prepared_at
                    ? t('admin.reportCards.preparedAt', { time: time(view.prepared_at) })
                    : undefined
              }
              action={
                <div className="flex flex-wrap gap-3">
                  {view.status === 'none' ? null : (
                    <Button variant="secondary" disabled={busy} onClick={() => void print()}>
                      <Printer className="mr-2 size-4" aria-hidden />
                      {t('admin.reportCards.printAll')}
                    </Button>
                  )}
                  {view.status === 'approved' ? null : (
                    <Button
                      variant={view.status === 'none' ? 'primary' : 'secondary'}
                      disabled={busy}
                      onClick={() => void run(() => reportCardsApi.prepare(examId, divisionId))}
                    >
                      {t(view.status === 'none' ? 'admin.reportCards.prepare' : 'admin.reportCards.prepareAgain')}
                    </Button>
                  )}
                  {isPrincipal && view.status !== 'none' ? (
                    <Button
                      variant={view.status === 'draft' ? 'primary' : 'destructive'}
                      disabled={busy}
                      onClick={() => setAsking(view.status === 'draft' ? 'approve' : 'withdraw')}
                    >
                      {t(view.status === 'draft' ? 'admin.reportCards.approve' : 'admin.reportCards.withdraw')}
                    </Button>
                  ) : null}
                </div>
              }
            />
            <div className="flex flex-wrap items-center gap-3 text-sm text-text">
              <Badge tone={REPORT_TONES[view.status]}>{t(`admin.reportCards.status.${view.status}`)}</Badge>
              <p>{t(`admin.reportCards.next.${view.status}`)}</p>
            </div>
            {view.cards.length === 0 ? (
              <PageEmpty message={t('admin.reportCards.none')} />
            ) : (
              <DataTable>
                <TableHead>
                  <tr>
                    <TableHeadCell>{t('admin.pickups.col.child')}</TableHeadCell>
                    <TableHeadCell>{t('admin.reportCards.marks')}</TableHeadCell>
                    <TableHeadCell>{t('admin.reportCards.total')}</TableHeadCell>
                    {hasGrades ? <TableHeadCell>{t('admin.otherGrades.title')}</TableHeadCell> : null}
                    <TableHeadCell>{t('roster.nav.attendance')}</TableHeadCell>
                    <TableHeadCell>{t('admin.reportCards.print')}</TableHeadCell>
                  </tr>
                </TableHead>
                <tbody>
                  {view.cards.map((card) => (
                    <tr key={card.student_id} className="align-top">
                      <td className="px-4 py-3 text-text">
                        <span className="font-medium">{card.student_name}</span>
                        <span className="block text-muted-foreground">{card.admission_no}</span>
                      </td>
                      <td className="px-4 py-3 text-text">
                        <ul className="flex flex-wrap gap-x-4 gap-y-1">
                          {card.subjects.map((s) => (
                            <li key={s.subject_id}>
                              {s.subject_name}{' '}
                              {s.score === null ? (
                                <span className="text-warning">{t('admin.reportCards.noMark')}</span>
                              ) : (
                                <span className="font-medium tabular-nums">{s.score}</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-text tabular-nums">
                        {card.percent === null ? (
                          '–'
                        ) : (
                          <>
                            {card.total} / {card.out_of}
                            <span className="block text-muted-foreground">{card.percent}%</span>
                          </>
                        )}
                      </td>
                      {hasGrades ? (
                        <td className="px-4 py-3 text-text">
                          <ul className="flex flex-wrap gap-x-4 gap-y-1">
                            {(card.grades ?? []).map((g) => (
                              <li key={g.area_id}>
                                {g.name}{' '}
                                {g.grade ? (
                                  <span className="font-medium">{g.grade}</span>
                                ) : (
                                  <span className="text-warning">{t('admin.otherGrades.none')}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-4 py-3 text-text tabular-nums">
                        {card.attendance ? (
                          <>
                            {card.attendance.present} / {card.attendance.marked}
                            <span className="block text-muted-foreground">{card.attendance.percent}%</span>
                          </>
                        ) : (
                          '–'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busy}
                          title={t('admin.reportCards.print')}
                          aria-label={t('admin.reportCards.printFor', { name: card.student_name })}
                          onClick={() => void print(card.student_id)}
                        >
                          <Printer className="size-4" aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </>
        ) : error ? null : (
          <Skeleton className="h-64 w-full" />
        )}
      </PageLayout>
      {asking && view?.prepared_at ? (
        <Modal title={t(`admin.reportCards.confirm.${asking}.title`)} onClose={() => setAsking(null)}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p>
              {t(`admin.reportCards.confirm.${asking}.body`, { class: view.class_label, cards: view.cards.length })}
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="ghost" onClick={() => setAsking(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                variant={asking === 'approve' ? 'primary' : 'destructive'}
                disabled={busy}
                onClick={() =>
                  void run(() => reportCardsApi.decide(examId, divisionId, asking, view.prepared_at!))
                }
              >
                {t(`admin.reportCards.${asking}`)}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </AppShell>
  );
}
