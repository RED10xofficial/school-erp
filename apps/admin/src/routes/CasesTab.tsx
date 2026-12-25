import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { DataTable, TableEmptyRow, TableHead, TableSkeletonRows } from '../components/PageLayout';
import { TablePagination } from '../components/TablePagination';
import { DEFAULT_TABLE_PAGE_SIZE, useTablePagination } from '../hooks/useTablePagination';
import { safetyApi, type CaseList, type CaseRow } from '../lib/safety-api';
import { CasePanel } from './CasePanel';
import type { ChosenChat } from './ChatAccessTab';

const COLUMNS = ['topic', 'student', 'sent', 'due', 'status'] as const;
const STATUS_TONE = { new: 'warning', handling: 'default', closed: 'success', cancelled: 'muted' } as const;

type Props = { canOpenChat: boolean; onOpenChat: (chat: ChosenChat) => void };

/** F46 — open cases first, by due date (the API's order). */
export function CasesTab({ canOpenChat, onOpenChat }: Props) {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<CaseList | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await safetyApi.cases();
    setFailed(!res.ok);
    if (res.ok) setList(res.body);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = list?.data ?? [];
  const pagination = useTablePagination(rows, DEFAULT_TABLE_PAGE_SIZE, '');
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' });
  const isOpen = (r: CaseRow) => r.status === 'new' || r.status === 'handling';
  const overdue = (r: CaseRow) => isOpen(r) && Date.parse(r.due_at) < Date.now();

  return (
    <div className="flex flex-col gap-4">
      {failed ? <ErrorState message={t('admin.safety.error.load')} onRetry={() => void load()} /> : null}
      <p className="text-sm text-muted-foreground">
        {list ? t('admin.safety.open', { total: rows.filter(isOpen).length }) : ''}
        {list && list.with_principal > 0 ? ` ${t('admin.safety.withPrincipal', { total: list.with_principal })}` : ''}
      </p>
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
                {t(`admin.safety.col.${key}`)}
              </th>
            ))}
            <th scope="col" className="px-4 py-3">
              <span className="sr-only">{t('admin.safety.view')}</span>
            </th>
          </tr>
        </TableHead>
        <tbody>
          {!list && !failed ? (
            <TableSkeletonRows columns={COLUMNS.length + 1} rows={4} />
          ) : rows.length === 0 ? (
            <TableEmptyRow colSpan={COLUMNS.length + 1} message={t('admin.safety.empty')} />
          ) : (
            pagination.pageItems.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 text-text">
                  {t(`cases.topic.${r.kind}.${r.topic}`)}
                  <span className="block text-text-muted">{t(`cases.kind.${r.kind}`)}</span>
                </td>
                <td className="px-4 py-3 text-text">
                  {r.student_name}
                  <span className="block text-text-muted">{r.class_label}</span>
                </td>
                <td className="px-4 py-3 text-text-muted">{date(r.created_at)}</td>
                <td className="px-4 py-3 text-text-muted">{isOpen(r) ? date(r.due_at) : '—'}</td>
                <td className="px-4 py-3">
                  <span className="flex flex-wrap gap-2">
                    <Badge tone={overdue(r) ? 'error' : STATUS_TONE[r.status]}>
                      {t(overdue(r) ? 'admin.safety.overdue' : r.status === 'new' ? 'admin.safety.new' : `cases.status.${r.status}`)}
                    </Badge>
                    {r.principal_only ? (
                      <Badge tone="error">{t(r.escalated ? 'admin.safety.escalated' : 'admin.safety.serious')}</Badge>
                    ) : null}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`${t('admin.safety.view')}: ${t(`cases.topic.${r.kind}.${r.topic}`)}, ${r.student_name}`}
                    onClick={() => setOpenId(r.id)}
                  >
                    {t('admin.safety.view')}
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
      <p className="text-sm text-muted-foreground">{t('admin.safety.recorded')}</p>
      {openId ? (
        <CasePanel
          key={openId}
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => void load()}
          onOpenChat={
            canOpenChat
              ? (chat) => {
                  setOpenId(null);
                  onOpenChat(chat);
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
