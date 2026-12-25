import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { certificatesApi, type CertificateList, type CertificateRow } from '../lib/certificates-api';
import { CertificateDetailPanel } from './CertificateDetailPanel';
import { CertificateIssuePanel } from './CertificateIssuePanel';

const STATUS_TONE = {
  open: 'warning',
  issued: 'success',
  refused: 'error',
  withdrawn: 'error',
  cancelled: 'muted',
} as const;

/** F42 — parents' requests for certificates, and the register of everything issued. */
export function CertificatesPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<CertificateList | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [open, setOpen] = useState<CertificateRow | 'new' | null>(null);

  const load = useCallback(async () => {
    const res = await certificatesApi.list();
    if (res.ok) setList(res.body);
    setFailed(!res.ok);
    return res.ok ? res.body : null;
  }, []);

  useEffect(() => void load(), [load]);

  async function loadMore() {
    if (!list?.next) return;
    setLoadingMore(true);
    const res = await certificatesApi.list(list.next);
    setLoadingMore(false);
    setFailed(!res.ok);
    if (res.ok) setList({ ...list, data: [...list.data, ...res.body.data], next: res.body.next });
  }

  /** A new certificate opens at once, so it can be printed. */
  async function saved(issuedId?: string) {
    setOpen(null);
    const next = await load();
    setOpen(next?.data.find((row) => row.id === issuedId) ?? null);
  }

  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });

  /** Everything in the first table is waiting, so only the register shows a status. */
  function table(rows: CertificateRow[] | null, empty: string, withStatus: boolean) {
    const columns = withStatus ? 5 : 4;
    return (
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.pickups.col.child')}</TableHeadCell>
            <TableHeadCell>{t('admin.certificates.col.certificate')}</TableHeadCell>
            <TableHeadCell>{t('admin.certificates.col.askedBy')}</TableHeadCell>
            {withStatus ? <TableHeadCell>{t('admin.staffLeave.status')}</TableHeadCell> : null}
            <TableHeadCell className="text-right">{t('roster.students.actions')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {rows === null ? (
            failed ? null : <TableSkeletonRows columns={columns} rows={3} />
          ) : rows.length === 0 ? (
            <TableEmptyRow colSpan={columns} message={empty} />
          ) : (
            rows.map((row) => {
              const action = t(row.status === 'open' ? 'admin.certificates.answer' : 'admin.certificates.open');
              return (
                <tr key={row.id} className="align-top">
                  <td className="min-w-32 px-4 py-3">
                    <div className="font-medium text-text">{row.student_name}</div>
                    <div className="text-sm text-muted-foreground">
                      {[row.class_label, row.admission_no].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td className="min-w-36 max-w-xs px-4 py-3">
                    <div className="text-text">{t(`certificates.type.${row.type}`)}</div>
                    <div className="text-sm text-muted-foreground">{row.number ?? row.purpose}</div>
                  </td>
                  <td className="min-w-28 px-4 py-3">
                    <div className="text-text">{row.asked_by ?? t('admin.certificates.byOffice')}</div>
                    <div className="text-sm text-muted-foreground">{day(row.created_at)}</div>
                  </td>
                  {withStatus ? (
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[row.status]}>{t(`certificates.status.${row.status}`)}</Badge>
                      {row.closed_at ? (
                        <div className="mt-1 whitespace-nowrap text-sm text-muted-foreground">{day(row.closed_at)}</div>
                      ) : null}
                    </td>
                  ) : null}
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant={row.status === 'open' ? 'default' : 'secondary'}
                      aria-label={t('admin.pickups.actionFor', { action, name: row.student_name })}
                      onClick={() => setOpen(row)}
                    >
                      {action}
                    </Button>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </DataTable>
    );
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.certificates.title')}
          subtitle={t('admin.certificates.subtitle')}
          action={<Button onClick={() => setOpen('new')}>{t('admin.certificates.new')}</Button>}
        />
        {failed ? <ErrorState message={t('admin.certificates.error.load')} onRetry={() => void load()} /> : null}
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-text">{t('admin.certificates.waiting')}</h2>
          {table(list?.waiting ?? null, t('admin.certificates.waitingEmpty'), false)}
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-text">{t('admin.certificates.register')}</h2>
          {table(list?.data ?? null, t('admin.certificates.registerEmpty'), true)}
          {list?.next ? (
            <Button variant="secondary" className="self-center" disabled={loadingMore} onClick={() => void loadMore()}>
              {t('admin.certificates.more')}
            </Button>
          ) : null}
        </section>
        {open === 'new' || (open && open.status === 'open') ? (
          <CertificateIssuePanel
            request={open === 'new' ? null : open}
            onClose={() => setOpen(null)}
            onSaved={(id) => void saved(id)}
          />
        ) : open ? (
          <CertificateDetailPanel row={open} onClose={() => setOpen(null)} onSaved={() => void saved()} />
        ) : null}
      </PageLayout>
    </AppShell>
  );
}
