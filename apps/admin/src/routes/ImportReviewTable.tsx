import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { DataTable, TableHead, TableHeadCell } from '../components/PageLayout';
import { TablePagination } from '../components/TablePagination';
import type { CheckedFile } from '../hooks/useRosterImport';
import { DEFAULT_TABLE_PAGE_SIZE, useTablePagination } from '../hooks/useTablePagination';
import type { ImportKind, ImportResultRow } from '../lib/import-api';
import { columnHeading } from '../lib/import-file';

const TONE = {
  ready: 'default',
  exists: 'muted',
  error: 'error',
  created: 'success',
  failed: 'error',
} as const;
/** Rows the office must act on come first. */
const ORDER = { error: 0, failed: 0, ready: 1, exists: 2, created: 3 };

type ImportReviewTableProps = {
  kind: ImportKind;
  file: CheckedFile;
  results: Map<number, ImportResultRow['status']>;
};

export function ImportReviewTable({ kind, file, results }: ImportReviewTableProps) {
  const { t } = useTranslation();
  const rows = file.rows
    .map((source) => {
      const check = file.checks.get(source.row);
      return {
        source,
        status: results.get(source.row) ?? check?.status ?? 'error',
        errors: check?.errors ?? [],
      };
    })
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.source.row - b.source.row);
  const pagination = useTablePagination(rows, DEFAULT_TABLE_PAGE_SIZE, file.name);

  return (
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
          <TableHeadCell>{t('admin.import.table.row')}</TableHeadCell>
          <TableHeadCell>{t(`admin.import.table.${kind}`)}</TableHeadCell>
          {kind === 'students' ? (
            <TableHeadCell>{t('admin.import.table.guardians')}</TableHeadCell>
          ) : null}
          <TableHeadCell>{t('admin.import.table.status')}</TableHeadCell>
        </tr>
      </TableHead>
      <tbody>
        {pagination.pageItems.map(({ source, status, errors }) => (
          <tr key={source.row}>
            <td className="px-4 py-3 align-top text-muted-foreground">{source.row}</td>
            <td className="px-4 py-3 align-top">
              <span className="block font-medium text-text">
                {source[kind === 'students' ? 'student_name' : 'teacher_name'] || '—'}
              </span>
              <span className="block text-sm text-muted-foreground">
                {kind === 'students'
                  ? [source.admission_no, source.class, source.division].filter(Boolean).join(' · ')
                  : source.email}
              </span>
            </td>
            {kind === 'students' ? (
              <td className="px-4 py-3 align-top text-sm">
                {(['guardian', 'guardian2'] as const).map((g) =>
                  source[`${g}_name`] || source[`${g}_email`] ? (
                    <span key={g} className="block text-text">
                      {source[`${g}_name`]}{' '}
                      <span className="text-muted-foreground">{source[`${g}_email`]}</span>
                    </span>
                  ) : null
                )}
              </td>
            ) : null}
            <td className="px-4 py-3 align-top text-sm">
              <Badge tone={TONE[status]}>{t(`admin.import.status.${status}`)}</Badge>
              {errors.length > 0 ? (
                <ul className="mt-1 flex flex-col gap-1 text-error">
                  {errors.map((e) => (
                    <li key={`${e.field}-${e.code}`}>
                      {columnHeading(e.field)}: {t(`admin.import.rowError.${e.code}`)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
