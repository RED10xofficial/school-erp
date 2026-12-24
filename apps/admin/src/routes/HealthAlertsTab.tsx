import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../components/ErrorState';
import { DataTable, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { childHealthApi, type HealthAlert } from '../lib/child-health-api';
import { ChildCell } from './ChildCell';
import { EmergencyContacts } from './EmergencyContacts';

const COLUMNS = 5;

export function HealthAlertsTab() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<HealthAlert[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const res = await childHealthApi.alerts();
    if (res.ok) setRows(res.body.data);
    setFailed(!res.ok);
  }, []);

  useEffect(() => void load(), [load]);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('admin.health.alerts.hint')}</p>
      {failed ? <ErrorState message={t('admin.health.error.load')} onRetry={() => void load()} /> : null}
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.pickups.col.child')}</TableHeadCell>
            <TableHeadCell>{t('health.allergies')}</TableHeadCell>
            <TableHeadCell>{t('health.conditions')}</TableHeadCell>
            <TableHeadCell>{t('health.instructions')}</TableHeadCell>
            <TableHeadCell>{t('health.contacts')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {rows === null ? (
            failed ? null : <TableSkeletonRows columns={COLUMNS} rows={3} />
          ) : rows.length === 0 ? (
            <TableEmptyRow colSpan={COLUMNS} message={t('admin.health.alerts.empty')} />
          ) : (
            rows.map((row) => (
              <tr key={row.student_id}>
                <td className="min-w-40 px-4 py-3 align-top">
                  <ChildCell child={row} />
                </td>
                <td className="max-w-xs min-w-32 px-4 py-3 align-top font-medium text-error">{row.allergies || '—'}</td>
                <td className="max-w-xs min-w-32 px-4 py-3 align-top text-text">{row.conditions || '—'}</td>
                <td className="max-w-xs min-w-32 px-4 py-3 align-top text-text">{row.instructions || '—'}</td>
                <td className="min-w-40 px-4 py-3 align-top">
                  <EmergencyContacts contacts={row.contacts} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
    </div>
  );
}
