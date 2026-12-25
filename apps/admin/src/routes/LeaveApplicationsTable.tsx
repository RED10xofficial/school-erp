import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { FileList } from '../components/FileList';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { TableSearch } from '../components/TableSearch';
import {
  DataTable,
  PageSurface,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import type { LeaveApplication } from '../lib/leave-api';
import {
  buildLeaveDisplayRows,
  filterLeaveApplications,
  leaveStatusTone,
  showClassColumn,
  type LeaveGroupBy,
} from '../lib/leave-display';

type LeaveApplicationsTableProps = {
  items: LeaveApplication[];
  loading: boolean;
  emptyMessage: string;
  search: string;
  onSearchChange: (value: string) => void;
  groupBy: LeaveGroupBy;
  onGroupByChange: (value: LeaveGroupBy) => void;
  mode: 'pending' | 'history';
  busyId?: string | null;
  onDecide?: (row: LeaveApplication, decision: 'approve' | 'reject') => void;
};

export function LeaveApplicationsTable({
  items,
  loading,
  emptyMessage,
  search,
  onSearchChange,
  groupBy,
  onGroupByChange,
  mode,
  busyId = null,
  onDecide,
}: LeaveApplicationsTableProps) {
  const { t } = useTranslation();
  const filteredItems = useMemo(
    () =>
      filterLeaveApplications(items, search, (status) =>
        t(`admin.leave.status.${status}`),
      ),
    [items, search, t],
  );
  const displayRows = useMemo(
    () => buildLeaveDisplayRows(filteredItems, groupBy),
    [filteredItems, groupBy],
  );
  const showClass = showClassColumn(groupBy);
  const showActions = mode === 'pending' && onDecide;
  const columnCount = 4 + (showClass ? 1 : 0) + (showActions ? 1 : 0);

  return (
    <div className="flex flex-col gap-4">
      {!loading ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <TableSearch
              id={`leave-search-${mode}`}
              value={search}
              onChange={onSearchChange}
              label={t('roster.table.searchLabel')}
              placeholder={t('admin.leave.searchPlaceholder')}
            />
          </div>
          <FieldSelect
            label={t('roster.table.groupBy')}
            value={groupBy}
            onChange={(value) => onGroupByChange(value as LeaveGroupBy)}
            required={false}
            className="sm:w-52"
          >
            <FieldSelectItem value="none">{t('roster.table.groupByNone')}</FieldSelectItem>
            <FieldSelectItem value="class">{t('admin.leave.groupBy.class')}</FieldSelectItem>
            <FieldSelectItem value="division">{t('admin.leave.groupBy.division')}</FieldSelectItem>
            <FieldSelectItem value="student">{t('admin.leave.groupBy.student')}</FieldSelectItem>
          </FieldSelect>
        </div>
      ) : null}

      <PageSurface>
        <DataTable>
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.leave.col.student')}</TableHeadCell>
              {showClass ? <TableHeadCell>{t('admin.leave.col.classDivision')}</TableHeadCell> : null}
              <TableHeadCell>{t('admin.leave.col.dates')}</TableHeadCell>
              <TableHeadCell>{t('admin.leave.col.reason')}</TableHeadCell>
              <TableHeadCell>{t('admin.leave.col.status')}</TableHeadCell>
              {showActions ? (
                <TableHeadCell className="text-right">{t('admin.leave.col.actions')}</TableHeadCell>
              ) : null}
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={columnCount} rows={4} />
            ) : items.length === 0 ? (
              <TableEmptyRow colSpan={columnCount} message={emptyMessage} />
            ) : filteredItems.length === 0 ? (
              <TableEmptyRow colSpan={columnCount} message={t('roster.table.noMatches')} />
            ) : (
              displayRows.map((row) =>
                row.kind === 'group' ? (
                  <tr key={`group-${row.key}`} className="bg-surface-sunken">
                    <td colSpan={columnCount} className="px-4 py-2 font-semibold text-text">
                      {row.label}
                      <span className="ml-2 font-normal text-muted-foreground">
                        {t('roster.table.groupCount', { count: row.count })}
                      </span>
                    </td>
                  </tr>
                ) : (
                  <tr key={row.application.id} className="border-b border-border/60">
                    <td className="px-4 py-3 align-top font-medium">
                      <div>{row.application.student_display_name}</div>
                      {row.application.admission_no ? (
                        <div className="text-sm text-muted-foreground">
                          {t('roster.students.admission')}: {row.application.admission_no}
                        </div>
                      ) : null}
                    </td>
                    {showClass ? (
                      <td className="px-4 py-3 align-top text-muted-foreground">
                        {row.application.class_name} · {row.application.division_name}
                      </td>
                    ) : null}
                    <td className="px-4 py-3 align-top">
                      <span className="whitespace-nowrap">{row.application.start_date}</span>
                      {row.application.start_date === row.application.end_date ? null : (
                        <span className="whitespace-nowrap"> → {row.application.end_date}</span>
                      )}
                      {row.application.day_part === 'full' ? null : (
                        <div className="text-sm text-muted-foreground">
                          {t(`leave.dayPart.${row.application.day_part}`)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top min-w-56 max-w-xs">
                      {row.application.reason}
                      {row.application.certificates.length > 0 ? (
                        <div className="mt-1">
                          <FileList files={row.application.certificates} />
                          <p className="text-xs text-muted-foreground">
                            {t('leave.certificate.until', { date: row.application.certificates_until })}
                          </p>
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <Badge tone={leaveStatusTone(row.application.status)}>
                        {t(`admin.leave.status.${row.application.status}`)}
                      </Badge>
                      {row.application.admin_override ? (
                        <span className="ml-2 text-xs text-muted-foreground">
                          {t('admin.leave.adminOverride')}
                        </span>
                      ) : null}
                    </td>
                    {showActions && onDecide ? (
                      <td className="px-4 py-3 align-top">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyId === row.application.id}
                            onClick={() => onDecide(row.application, 'reject')}
                          >
                            {t('admin.leave.reject')}
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyId === row.application.id}
                            onClick={() => onDecide(row.application, 'approve')}
                          >
                            {t('admin.leave.approve')}
                          </Button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ),
              )
            )}
          </tbody>
        </DataTable>
      </PageSurface>
    </div>
  );
}
