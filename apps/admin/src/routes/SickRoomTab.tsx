import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { DataTable, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { childHealthApi, type Outcome, type SickRoomVisit } from '../lib/child-health-api';
import { meetingDate } from '../lib/meetings-api';
import { ChildCell } from './ChildCell';
import { SickRoomVisitPanel } from './SickRoomVisitPanel';

const COLUMNS = 6;

export const OUTCOME_TONE: Record<Outcome, 'warning' | 'success' | 'muted' | 'error'> = {
  resting: 'warning',
  class: 'success',
  home: 'muted',
  doctor: 'error',
};

export function SickRoomTab() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<SickRoomVisit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<SickRoomVisit | 'new' | null>(null);

  const load = useCallback(async () => {
    const res = await childHealthApi.visits();
    if (res.ok) setRows(res.body.data);
    setFailed(!res.ok);
  }, []);

  useEffect(() => void load(), [load]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('admin.health.visits.hint')}</p>
        <Button onClick={() => setOpen('new')}>{t('admin.health.visits.add')}</Button>
      </div>
      {failed ? <ErrorState message={t('admin.health.error.load')} onRetry={() => void load()} /> : null}
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.pickups.col.when')}</TableHeadCell>
            <TableHeadCell>{t('admin.pickups.col.child')}</TableHeadCell>
            <TableHeadCell>{t('admin.health.problem')}</TableHeadCell>
            <TableHeadCell>{t('admin.health.action')}</TableHeadCell>
            <TableHeadCell>{t('admin.health.outcome')}</TableHeadCell>
            <TableHeadCell className="text-right">{t('roster.students.actions')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {rows === null ? (
            failed ? null : <TableSkeletonRows columns={COLUMNS} rows={3} />
          ) : rows.length === 0 ? (
            <TableEmptyRow colSpan={COLUMNS} message={t('admin.health.visits.empty')} />
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-3 align-top whitespace-nowrap">
                  <div className="font-medium text-text">{row.time}</div>
                  <div className="text-sm text-muted-foreground">
                    {row.today ? t('admin.pickups.today') : meetingDate(row.date, i18n.language)}
                  </div>
                </td>
                <td className="min-w-32 px-4 py-3 align-top">
                  <ChildCell child={row} />
                </td>
                <td className="max-w-xs min-w-28 px-4 py-3 align-top text-text">{row.problem}</td>
                <td className="max-w-xs min-w-28 px-4 py-3 align-top text-text">{row.action}</td>
                <td className="px-4 py-3 align-top">
                  <Badge tone={OUTCOME_TONE[row.outcome]}>{t(`health.outcome.${row.outcome}`)}</Badge>
                </td>
                <td className="px-4 py-3 text-right align-top">
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={t('admin.pickups.actionFor', { action: t('admin.health.change'), name: row.student_name })}
                    onClick={() => setOpen(row)}
                  >
                    {t('admin.health.change')}
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
      {open ? (
        <SickRoomVisitPanel
          visit={open === 'new' ? null : open}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
