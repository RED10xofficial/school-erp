import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import {
  DataTable,
  PageHeader,
  PageLayout,
  PageSurface,
  SortableTableHeadCell,
  TableEmptyRow,
  TableHead,
  TableSkeletonRows,
} from '../components/PageLayout';
import { TablePagination } from '../components/TablePagination';
import { TableSearch } from '../components/TableSearch';
import { DEFAULT_TABLE_PAGE_SIZE, useTablePagination } from '../hooks/useTablePagination';
import { useTableSort } from '../hooks/useTableSort';
import { aiApi, type AiConsentRow, type AiSettings } from '../lib/ai-api';
import type { MeUser } from '../lib/auth-api';
import { matchesTableSearch } from '../lib/table-search';
import { sortTableRows } from '../lib/table-sort';

type AiHelperPageProps = { user: MeUser; onLogout: () => void };

const STATUS_TONE = { accepted: 'success', withdrawn: 'warning', none: 'muted' } as const;

const COLUMNS = ['student', 'class', 'guardian', 'status', 'date'] as const;
type SortKey = (typeof COLUMNS)[number];
/** Agreed first, then withdrawn, then not yet: the same order in both languages. */
const STATUS_ORDER = { accepted: '0', withdrawn: '1', none: '2' } as const;

function sortValue(row: AiConsentRow, key: string): string {
  switch (key as SortKey) {
    case 'class':
      return `${row.class_name} ${row.division_name}`;
    case 'guardian':
      return row.primary_guardian ?? '';
    case 'status':
      return STATUS_ORDER[row.status];
    case 'date':
      return row.accepted_at ?? row.revoked_at ?? '';
    default:
      return row.name;
  }
}

/** F16 — the school's AI switch, and which primary guardians have agreed. Admin cannot agree for them. */
export function AiHelperPage({ user, onLogout }: AiHelperPageProps) {
  const { t, i18n } = useTranslation();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [rows, setRows] = useState<AiConsentRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [s, c] = await Promise.all([aiApi.settings(), aiApi.consents()]);
    setLoading(false);
    if (!s.ok || !c.ok) {
      setError(t('admin.ai.error.load'));
      return;
    }
    setSettings(s.body);
    setRows(c.body.data);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(enabled: boolean) {
    if (enabled && !window.confirm(t('admin.ai.confirmOn'))) return;
    setSaving(true);
    setError(null);
    const res = await aiApi.setEnabled(enabled);
    setSaving(false);
    if (!res.ok) {
      setError(t('admin.ai.error.save'));
      return;
    }
    setSettings(res.body);
  }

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
  const agreed = rows.filter((r) => r.status === 'accepted').length;
  const formatDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium' }) : '—';

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.ai.title')} subtitle={t('admin.ai.subtitle')} />
        {error ? <ErrorState message={error} onRetry={load} /> : null}

        {settings ? (
          <PageSurface className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="flex items-center gap-2 text-base font-medium text-text">
                {t('admin.ai.switch')}
                <Badge tone={settings.enabled ? 'success' : 'muted'}>
                  {t(settings.enabled ? 'admin.ai.on' : 'admin.ai.off')}
                </Badge>
              </p>
              <p className="text-sm text-muted-foreground">
                {settings.provider && settings.provider !== 'demo'
                  ? t('admin.ai.connectedProvider', { model: settings.provider })
                  : t(settings.provider ? 'admin.ai.demoProvider' : 'admin.ai.noProvider')}
              </p>
            </div>
            <Button
              variant={settings.enabled ? 'secondary' : 'default'}
              disabled={saving}
              onClick={() => void toggle(!settings.enabled)}
            >
              {t(settings.enabled ? 'admin.ai.turnOff' : 'admin.ai.turnOn')}
            </Button>
          </PageSurface>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {loading ? '' : t('admin.ai.agreedCount', { agreed, total: rows.length })}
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
                  label={t(`admin.ai.col.${key}`)}
                  sortKey={key}
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={() => toggleSort(key)}
                />
              ))}
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={5} rows={6} />
            ) : visible.length === 0 ? (
              <TableEmptyRow colSpan={5} message={t('admin.ai.empty')} />
            ) : (
              pagination.pageItems.map((r) => (
                <tr key={r.student_id}>
                  <td className="px-4 py-3 text-text">{r.name}</td>
                  <td className="px-4 py-3 text-text-muted">
                    {r.class_name} {r.division_name}
                  </td>
                  <td className="px-4 py-3 text-text-muted">{r.primary_guardian ?? '—'}</td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONE[r.status]}>{t(`admin.ai.status.${r.status}`)}</Badge>
                  </td>
                  <td className="px-4 py-3 text-text-muted">{formatDate(r.accepted_at ?? r.revoked_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
      </PageLayout>
    </AppShell>
  );
}
