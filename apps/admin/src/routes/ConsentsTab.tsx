import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import {
  DataTable,
  SortableTableHeadCell,
  TableEmptyRow,
  TableHead,
  TableSkeletonRows,
} from '../components/PageLayout';
import { TablePagination } from '../components/TablePagination';
import { TableSearch } from '../components/TableSearch';
import { DEFAULT_TABLE_PAGE_SIZE, useTablePagination } from '../hooks/useTablePagination';
import { useTableSort } from '../hooks/useTableSort';
import {
  CONSENT_PURPOSES,
  privacyApi,
  type ConsentPurpose,
  type ConsentRow,
} from '../lib/privacy-api';
import { matchesTableSearch } from '../lib/table-search';
import { sortTableRows } from '../lib/table-sort';
import { ConsentLogPanel } from './ConsentLogPanel';

const STATUS_TONE = { accepted: 'success', withdrawn: 'warning', none: 'muted' } as const;
/** Needs attention first; the same order in both languages. */
const STATUS_ORDER = { withdrawn: '0', none: '1', accepted: '2' } as const;

const COLUMNS = ['student', 'class', 'guardian', ...CONSENT_PURPOSES] as const;
type SortKey = (typeof COLUMNS)[number];

function sortValue(row: ConsentRow, key: string): string {
  switch (key as SortKey) {
    case 'student':
      return row.name;
    case 'class':
      return `${row.class_name} ${row.division_name}`;
    case 'guardian':
      return row.primary_guardian ?? '';
    default:
      return STATUS_ORDER[row[key as ConsentPurpose]];
  }
}

/** F28 — who has agreed to what. Read-only: the office cannot agree for a parent. */
export function ConsentsTab() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ConsentRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [openRow, setOpenRow] = useState<ConsentRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const list = await privacyApi.consents().catch(() => null);
    setLoading(false);
    if (!list?.ok) {
      setFailed(true);
      return;
    }
    setRows(list.body.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const { sortKey, sortDirection, toggleSort } = useTableSort<SortKey>('student');
  const visible = useMemo(
    () =>
      sortTableRows(
        rows.filter((r) =>
          matchesTableSearch(query, r.name, `${r.class_name} ${r.division_name}`, r.primary_guardian),
        ),
        sortKey,
        sortDirection,
        sortValue,
      ),
    [query, rows, sortDirection, sortKey],
  );
  const pagination = useTablePagination(visible, DEFAULT_TABLE_PAGE_SIZE, query, sortKey, sortDirection);
  const columnCount = COLUMNS.length + 1;

  return (
    <>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t('admin.privacy.subtitle')}</p>
        {failed ? <ErrorState message={t('admin.privacy.error.load')} onRetry={() => void load()} /> : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {loading || failed
              ? ''
              : t('admin.privacy.count', {
                  agreed: rows.filter((r) => r.core === 'accepted').length,
                  total: rows.length,
                })}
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
                <SortableTableHeadCell
                  key={key}
                  label={t(`admin.privacy.col.${key}`)}
                  sortKey={key}
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={() => toggleSort(key)}
                />
              ))}
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">{t('admin.privacy.log.open')}</span>
              </th>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={columnCount} rows={6} />
            ) : visible.length === 0 ? (
              <TableEmptyRow colSpan={columnCount} message={t('admin.ai.empty')} />
            ) : (
              pagination.pageItems.map((r) => (
                <tr key={r.student_id}>
                  <td className="px-4 py-3 text-text">
                    <span className="flex flex-wrap items-center gap-2">
                      {r.name}
                      {r.frozen ? <Badge tone="warning">{t('admin.privacy.frozen')}</Badge> : null}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-text-muted">
                    {r.class_name} {r.division_name}
                  </td>
                  <td className="px-4 py-3 text-text-muted">{r.primary_guardian ?? '—'}</td>
                  {CONSENT_PURPOSES.map((purpose) => (
                    <td key={purpose} className="px-4 py-3">
                      <Badge tone={STATUS_TONE[r[purpose]]}>{t(`admin.ai.status.${r[purpose]}`)}</Badge>
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={t('admin.privacy.log.title', { name: r.name })}
                      onClick={() => setOpenRow(r)}
                    >
                      {t('admin.privacy.log.open')}
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
      </div>
      {openRow ? <ConsentLogPanel row={openRow} onClose={() => setOpenRow(null)} /> : null}
    </>
  );
}
