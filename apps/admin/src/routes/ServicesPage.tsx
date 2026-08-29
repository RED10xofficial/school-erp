import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpCircle, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import {
  DataTable,
  PageHeader,
  PageLayout,
  SortableTableHeadCell,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import { TableSearch } from '../components/TableSearch';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { matchesTableSearch } from '../lib/table-search';
import { sortTableRows } from '../lib/table-sort';
import { useTableSort } from '../hooks/useTableSort';
import { useTablePagination, DEFAULT_TABLE_PAGE_SIZE } from '../hooks/useTablePagination';
import { TablePagination } from '../components/TablePagination';
import { apiErrorMessage, rosterApi, type ClassWithDivisions } from '../lib/roster-api';
import { servicesApi, type ServiceOffer } from '../lib/services-api';
import { serviceAudienceLabel } from '../lib/services-display';
import { ServicePanel } from './ServicePanel';

type ServicesPageProps = { user: MeUser; onLogout: () => void };

type ServiceStatusFilter = 'all' | 'open' | 'closed' | 'full';

function matchesServiceStatusFilter(offer: ServiceOffer, filter: ServiceStatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'closed') return offer.status === 'closed';
  if (filter === 'full') return offer.status === 'open' && offer.enrolled_count >= offer.capacity;
  return offer.status === 'open' && offer.enrolled_count < offer.capacity;
}

function serviceStatusTone(offer: ServiceOffer): 'success' | 'warning' | 'blocked' | 'muted' {
  if (offer.status === 'closed') return 'muted';
  if (offer.enrolled_count >= offer.capacity) return 'blocked';
  return 'success';
}

function serviceStatusLabelKey(offer: ServiceOffer): string {
  if (offer.status === 'closed') return 'admin.services.status.closed';
  if (offer.enrolled_count >= offer.capacity) return 'admin.services.status.full';
  return 'admin.services.status.open';
}

export function ServicesPage({ user, onLogout }: ServicesPageProps) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ServiceOffer[]>([]);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editOffer, setEditOffer] = useState<ServiceOffer | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ServiceStatusFilter>('all');
  const { sortKey, sortDirection, toggleSort } = useTableSort<'title'>('title');

  const filtered = useMemo(() => {
    return rows
      .filter((row) => matchesServiceStatusFilter(row, statusFilter))
      .filter((row) =>
        matchesTableSearch(search, row.title, row.description ?? '', String(row.capacity)),
      );
  }, [rows, search, statusFilter]);

  const sorted = useMemo(
    () => sortTableRows(filtered, sortKey, sortDirection, (row) => row.title),
    [filtered, sortDirection, sortKey],
  );

  const pagination = useTablePagination(
    sorted,
    DEFAULT_TABLE_PAGE_SIZE,
    search,
    sortKey,
    sortDirection,
    statusFilter,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await servicesApi.list();
    if (!res.ok) {
      setError(t('admin.services.error.load'));
      setLoading(false);
      return;
    }
    const classRes = await rosterApi.listClasses();
    if (classRes.ok) setClasses(classRes.body.items);
    setRows(res.body.data);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handlePromote(offer: ServiceOffer) {
    if (
      !window.confirm(
        t('admin.services.promoteConfirm', {
          title: offer.title,
          count: offer.waitlist_count,
        }),
      )
    ) {
      return;
    }
    const res = await servicesApi.promoteWaitlist(offer.id);
    if (!res.ok) {
      setError(apiErrorMessage(res.body, t('admin.services.error.promote')));
      return;
    }
    await load();
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.services.title')}
          subtitle={t('admin.services.subtitle')}
          action={<Button onClick={() => setShowCreate(true)}>{t('admin.services.add')}</Button>}
        />
        {error ? <ErrorState message={error} onRetry={load} /> : null}
        {!loading ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <TableSearch
                value={search}
                onChange={setSearch}
                label={t('roster.table.searchLabel')}
                placeholder={t('admin.services.searchPlaceholder')}
              />
            </div>
            <FieldSelect
              label={t('admin.services.filter.status')}
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as ServiceStatusFilter)}
              required={false}
              className="sm:w-52"
            >
              <FieldSelectItem value="all">{t('admin.services.filter.all')}</FieldSelectItem>
              <FieldSelectItem value="open">{t('admin.services.status.open')}</FieldSelectItem>
              <FieldSelectItem value="full">{t('admin.services.status.full')}</FieldSelectItem>
              <FieldSelectItem value="closed">{t('admin.services.status.closed')}</FieldSelectItem>
            </FieldSelect>
          </div>
        ) : null}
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
              <SortableTableHeadCell
                label={t('admin.services.col.title')}
                sortKey="title"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={() => toggleSort('title')}
              />
              <TableHeadCell>{t('admin.services.col.audience')}</TableHeadCell>
              <TableHeadCell>{t('admin.services.col.enrolment')}</TableHeadCell>
              <TableHeadCell>{t('admin.services.col.waitlist')}</TableHeadCell>
              <TableHeadCell>{t('admin.services.col.status')}</TableHeadCell>
              <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={6} rows={5} />
            ) : rows.length === 0 ? (
              <TableEmptyRow
                colSpan={6}
                message={t('admin.services.empty')}
                actionLabel={t('admin.services.add')}
                onAction={() => setShowCreate(true)}
              />
            ) : filtered.length === 0 ? (
              <TableEmptyRow colSpan={6} message={t('roster.table.noMatches')} />
            ) : (
              pagination.pageItems.map((offer) => {
                const canPromote =
                  offer.waitlist_count > 0 && offer.enrolled_count < offer.capacity;
                return (
                  <tr key={offer.id}>
                    <td className="px-4 py-3 text-text">{offer.title}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {serviceAudienceLabel(offer, classes, t)}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {t('admin.services.enrolmentCount', {
                        enrolled: offer.enrolled_count,
                        capacity: offer.capacity,
                      })}
                    </td>
                    <td className="px-4 py-3 text-text-muted">{offer.waitlist_count}</td>
                    <td className="px-4 py-3">
                      <Badge tone={serviceStatusTone(offer)}>{t(serviceStatusLabelKey(offer))}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <TableRowActionsMenu
                        triggerLabel={t('roster.table.openActionsFor', { name: offer.title })}
                        triggerTitle={t('roster.table.openActions')}
                        actions={[
                          {
                            id: 'edit',
                            label: t('admin.services.edit'),
                            icon: Pencil,
                            onSelect: () => setEditOffer(offer),
                          },
                          ...(canPromote
                            ? [
                                {
                                  id: 'promote',
                                  label: t('admin.services.promote'),
                                  icon: ArrowUpCircle,
                                  onSelect: () => void handlePromote(offer),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </DataTable>
      </PageLayout>

      {showCreate ? (
        <ServicePanel
          onClose={() => setShowCreate(false)}
          onSaved={async () => {
            setShowCreate(false);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}

      {editOffer ? (
        <ServicePanel
          offer={editOffer}
          onClose={() => setEditOffer(null)}
          onSaved={async () => {
            setEditOffer(null);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}
    </AppShell>
  );
}
