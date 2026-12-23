import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { DataTable, TableEmptyRow, TableHead, TableSkeletonRows } from '../components/PageLayout';
import { TablePagination } from '../components/TablePagination';
import { TableSearch } from '../components/TableSearch';
import { DEFAULT_TABLE_PAGE_SIZE, useTablePagination } from '../hooks/useTablePagination';
import { privacyApi, type DataRequestRow } from '../lib/privacy-api';
import { matchesTableSearch } from '../lib/table-search';
import { DataRequestPanel } from './DataRequestPanel';

const COLUMNS = ['type', 'student', 'guardian', 'sent', 'due', 'status'] as const;
const STATUS_TONE = { open: 'warning', done: 'success', refused: 'muted', cancelled: 'muted' } as const;

/** F30 — parents' data requests: open ones first, by due date (the API's order). */
export function DataRequestsTab() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<DataRequestRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [openRow, setOpenRow] = useState<DataRequestRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await privacyApi.requests().catch(() => null);
    setLoading(false);
    if (res?.ok) setRows(res.body.data);
    else setFailed(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = rows.filter((r) =>
    matchesTableSearch(
      query,
      r.student_name,
      `${r.class_name} ${r.division_name}`,
      r.guardian?.name,
      t(`admin.dataRequests.type.${r.type}`),
    ),
  );
  const pagination = useTablePagination(visible, DEFAULT_TABLE_PAGE_SIZE, query);
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' });
  const overdue = (r: DataRequestRow) => r.status === 'open' && !r.erase_on && Date.parse(r.due_at) < Date.now();
  const statusKey = (r: DataRequestRow) => {
    if (r.erased) return 'admin.dataRequests.erased';
    if (r.erase_on) return r.erasing ? 'admin.dataRequests.erasing' : 'admin.dataRequests.scheduled';
    return overdue(r) ? 'admin.dataRequests.overdue' : `admin.dataRequests.status.${r.status}`;
  };

  /** `stale` when the request had already been closed by someone else. */
  function handleClosed(stale: boolean) {
    setOpenRow(null);
    setNotice(stale ? t('admin.dataRequests.error.closed') : null);
    void load();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('admin.dataRequests.intro')}</p>
      {failed ? (
        <ErrorState message={t('admin.dataRequests.error.load')} onRetry={() => void load()} />
      ) : null}
      {notice ? <ErrorState message={notice} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {loading || failed
            ? ''
            : t('admin.dataRequests.open', { open: rows.filter((r) => r.status === 'open').length })}
        </p>
        <TableSearch
          value={query}
          onChange={setQuery}
          label={t('admin.ai.search')}
          placeholder={t('admin.ai.searchHint')}
        />
      </div>
      <DataTable
        footer={
          <TablePagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            rangeFrom={pagination.rangeFrom}
            rangeTo={pagination.rangeTo}
            onPageChange={pagination.setPage}
          />
        }
      >
        <TableHead>
          <tr>
            {COLUMNS.map((key) => (
              <th key={key} scope="col" className="px-4 py-3">
                {t(`admin.dataRequests.col.${key}`)}
              </th>
            ))}
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">{t('admin.dataRequests.view')}</span>
            </th>
          </tr>
        </TableHead>
        <tbody>
          {loading ? (
            <TableSkeletonRows columns={COLUMNS.length + 1} rows={4} />
          ) : visible.length === 0 ? (
            <TableEmptyRow colSpan={COLUMNS.length + 1} message={t('admin.dataRequests.empty')} />
          ) : (
            pagination.pageItems.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 text-text">{t(`admin.dataRequests.type.${r.type}`)}</td>
                <td className="px-4 py-3 text-text">
                  {r.student_name}
                  <span className="block text-text-muted">
                    {r.class_name} {r.division_name}
                  </span>
                </td>
                <td className="px-4 py-3 text-text-muted">{r.guardian?.name ?? '—'}</td>
                <td className="px-4 py-3 text-text-muted">{date(r.created_at)}</td>
                <td className="px-4 py-3 text-text-muted">{r.status === 'open' && !r.erase_on ? date(r.due_at) : '—'}</td>
                <td className="px-4 py-3">
                  <Badge tone={overdue(r) ? 'error' : STATUS_TONE[r.status]}>
                    {t(statusKey(r))}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`${t('admin.dataRequests.view')}: ${t(`admin.dataRequests.type.${r.type}`)}, ${r.student_name}`}
                    onClick={() => {
                      setNotice(null);
                      setOpenRow(r);
                    }}
                  >
                    {t('admin.dataRequests.view')}
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
      {openRow ? (
        <DataRequestPanel row={openRow} onClose={() => setOpenRow(null)} onClosed={handleClosed} />
      ) : null}
    </div>
  );
}
