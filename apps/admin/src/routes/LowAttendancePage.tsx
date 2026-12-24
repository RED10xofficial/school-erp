import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import {
  DataTable,
  PageHeader,
  PageLayout,
  PageSurface,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import { attendanceApi, type LowAttendance } from '../lib/attendance-api';
import type { MeUser } from '../lib/auth-api';
import { meetingDate } from '../lib/meetings-api';

const COLUMNS = 4;
/** Offered the first time; the school decides. */
const SUGGESTED_LIMIT = '75';

/** F36 — the school's attendance limit, and the children below it. */
export function LowAttendancePage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<LowAttendance | null>(null);
  const [limit, setLimit] = useState('');
  const [error, setError] = useState<'load' | 'save' | 'limit' | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const show = useCallback((next: LowAttendance) => {
    setData(next);
    setLimit(next.limit === null ? SUGGESTED_LIMIT : String(next.limit));
  }, []);

  const load = useCallback(async () => {
    setError(null);
    const res = await attendanceApi.getLow();
    if (res.ok) show(res.body);
    else setError('load');
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(value: number | null) {
    setBusy(true);
    setSaved(false);
    const res = await attendanceApi.setLowLimit(value);
    setBusy(false);
    setError(res.ok ? null : 'save');
    if (!res.ok) return;
    show(res.body);
    setSaved(true);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = Number(limit);
    if (!Number.isInteger(value) || value < 1 || value > 100) setError('limit');
    else void save(value);
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.lowAttendance.title')} subtitle={t('admin.lowAttendance.subtitle')} />
        {error === 'load' || error === 'save' ? (
          <ErrorState
            message={t(`admin.lowAttendance.error.${error}`)}
            onRetry={error === 'load' ? () => void load() : undefined}
          />
        ) : null}
        {data ? (
          <PageSurface className="p-4">
            <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-48">
                  <Input
                    label={t('admin.lowAttendance.limit')}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100}
                    value={limit}
                    error={error === 'limit' ? t('admin.lowAttendance.error.limit') : null}
                    onChange={(e) => {
                      setLimit(e.target.value);
                      setSaved(false);
                      setError(null);
                    }}
                  />
                </div>
                <Button type="submit" disabled={busy}>
                  {data.limit === null ? t('admin.lowAttendance.switchOn') : t('admin.lowAttendance.save')}
                </Button>
                {data.limit === null ? null : (
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => void save(null)}>
                    {t('admin.lowAttendance.switchOff')}
                  </Button>
                )}
                {saved ? (
                  <p className="text-sm text-success" role="status">
                    {t('admin.lowAttendance.saved')}
                  </p>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground">
                {t('admin.lowAttendance.rules', {
                  date: meetingDate(data.since, i18n.language),
                  days: data.min_days,
                })}
              </p>
            </form>
          </PageSurface>
        ) : null}
        <DataTable>
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.pickups.col.child')}</TableHeadCell>
              <TableHeadCell>{t('admin.lowAttendance.col.class')}</TableHeadCell>
              <TableHeadCell>{t('admin.lowAttendance.col.days')}</TableHeadCell>
              <TableHeadCell>{t('admin.lowAttendance.col.percent')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {data === null ? (
              error ? null : <TableSkeletonRows columns={COLUMNS} rows={3} />
            ) : data.students.length === 0 ? (
              <TableEmptyRow
                colSpan={COLUMNS}
                message={
                  data.limit === null
                    ? t('admin.lowAttendance.off')
                    : t('admin.lowAttendance.empty', { limit: data.limit })
                }
              />
            ) : (
              data.students.map((row) => (
                <tr key={row.student_id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-text">{row.name}</div>
                    <div className="text-sm text-muted-foreground">{row.admission_no}</div>
                  </td>
                  <td className="px-4 py-3 text-text">
                    {row.class_name} {row.division_name}
                  </td>
                  <td className="px-4 py-3 text-text">
                    {t('admin.lowAttendance.days', { present: row.present, marked: row.marked })}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="error">{row.percent}%</Badge>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
      </PageLayout>
    </AppShell>
  );
}
