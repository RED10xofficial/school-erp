import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { DataTable, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { meetingDate } from '../lib/meetings-api';
import { staffLeaveApi, type StaffLeave, type StaffLeaveList } from '../lib/staff-leave-api';
import { AllowancesPanel } from './AllowancesPanel';
import { StaffLeaveAnswerPanel } from './StaffLeaveAnswerPanel';
import { StaffLeaveFormPanel } from './StaffLeaveFormPanel';

const COLUMNS = 5;

const STATUS_TONE = { pending: 'warning', approved: 'success', rejected: 'error', cancelled: 'muted' } as const;

export function StaffLeaveTab() {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<StaffLeaveList | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<StaffLeave | 'new' | 'allowances' | null>(null);

  const load = useCallback(async () => {
    const res = await staffLeaveApi.list();
    if (res.ok) setList(res.body);
    setFailed(!res.ok);
  }, []);

  useEffect(() => void load(), [load]);

  const saved = () => {
    setOpen(null);
    void load();
  };
  const date = (value: string) => meetingDate(value, i18n.language);
  const canEnd = (row: StaffLeave) => row.status === 'approved' && row.end >= (list?.today ?? '');
  // Waiting ones first; the server sends the latest days first.
  const rows = list && [...list.data].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('admin.staffLeave.list.hint')}</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" disabled={!list} onClick={() => setOpen('allowances')}>
            {t('admin.staffLeave.allowances')}
          </Button>
          <Button disabled={!list} onClick={() => setOpen('new')}>
            {t('admin.staffLeave.add')}
          </Button>
        </div>
      </div>
      {failed ? <ErrorState message={t('admin.staffLeave.error.load')} onRetry={() => void load()} /> : null}
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.staffLeave.teacher')}</TableHeadCell>
            <TableHeadCell>{t('admin.staffLeave.days')}</TableHeadCell>
            <TableHeadCell>{t('admin.staffLeave.kind')}</TableHeadCell>
            <TableHeadCell>{t('admin.staffLeave.status')}</TableHeadCell>
            <TableHeadCell className="text-right">{t('roster.students.actions')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {rows === null ? (
            failed ? null : <TableSkeletonRows columns={COLUMNS} rows={3} />
          ) : rows.length === 0 ? (
            <TableEmptyRow colSpan={COLUMNS} message={t('admin.staffLeave.list.empty')} />
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <td className="min-w-32 px-4 py-3 align-top font-medium text-text">{row.teacher_name}</td>
                <td className="min-w-40 px-4 py-3 align-top">
                  <div className="text-text">
                    {date(row.start)}
                    {row.end > row.start ? ` – ${date(row.end)}` : ''}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {t('admin.staffLeave.schoolDays', { count: row.days })}
                  </div>
                </td>
                <td className="max-w-xs min-w-32 px-4 py-3 align-top">
                  <div className="text-text">{t(`staffLeave.type.${row.type}`)}</div>
                  {row.reason ? <div className="text-sm text-muted-foreground">{row.reason}</div> : null}
                </td>
                <td className="px-4 py-3 align-top">
                  <Badge tone={STATUS_TONE[row.status]}>{t(`staffLeave.status.${row.status}`)}</Badge>
                  {row.note ? <div className="mt-1 max-w-xs text-sm text-muted-foreground">{row.note}</div> : null}
                </td>
                <td className="px-4 py-3 text-right align-top">
                  {row.status === 'pending' || canEnd(row) ? (
                    <Button
                      size="sm"
                      className="whitespace-nowrap"
                      variant={row.status === 'pending' ? 'default' : 'secondary'}
                      aria-label={t('admin.pickups.actionFor', {
                        action: t(row.status === 'pending' ? 'admin.staffLeave.answer' : 'admin.staffLeave.end'),
                        name: row.teacher_name,
                      })}
                      onClick={() => setOpen(row)}
                    >
                      {t(row.status === 'pending' ? 'admin.staffLeave.answer' : 'admin.staffLeave.end')}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
      {list && open === 'allowances' ? (
        <AllowancesPanel allowances={list.allowances} onClose={() => setOpen(null)} onSaved={saved} />
      ) : null}
      {list && open === 'new' ? (
        <StaffLeaveFormPanel teachers={list.teachers} today={list.today} onClose={() => setOpen(null)} onSaved={saved} />
      ) : null}
      {list && open && typeof open === 'object' ? (
        <StaffLeaveAnswerPanel leave={open} today={list.today} onClose={() => setOpen(null)} onSaved={saved} />
      ) : null}
    </div>
  );
}
