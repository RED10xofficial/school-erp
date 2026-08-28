import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { ErrorState } from '../components/ErrorState';
import { PageHeader, PageLayout, PageSurface } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { leaveApi, type LeaveApplication } from '../lib/leave-api';
import type { LeaveGroupBy } from '../lib/leave-display';
import { LeaveApplicationsTable } from './LeaveApplicationsTable';

type LeavePageProps = { user: MeUser; onLogout: () => void };
type LeaveTab = 'pending' | 'history';

export function LeavePage({ user, onLogout }: LeavePageProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<LeaveTab>('pending');
  const [groupBy, setGroupBy] = useState<LeaveGroupBy>('none');
  const [pendingItems, setPendingItems] = useState<LeaveApplication[]>([]);
  const [historyItems, setHistoryItems] = useState<LeaveApplication[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingSearch, setPendingSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPending = useCallback(async () => {
    setPendingLoading(true);
    setError(null);
    const res = await leaveApi.list('pending');
    if (!res.ok) {
      setError(t('admin.leave.error.load'));
      setPendingLoading(false);
      return;
    }
    setPendingItems(res.body.data);
    setPendingLoading(false);
  }, [t]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setError(null);
    const res = await leaveApi.listHistory();
    if (!res.ok) {
      setError(t('admin.leave.error.loadHistory'));
      setHistoryLoading(false);
      return;
    }
    setHistoryItems(res.body.data);
    setHistoryLoaded(true);
    setHistoryLoading(false);
  }, [t]);

  useEffect(() => {
    void loadPending();
  }, [loadPending]);

  useEffect(() => {
    if (tab === 'history' && !historyLoaded) {
      void loadHistory();
    }
  }, [historyLoaded, loadHistory, tab]);

  async function decide(row: LeaveApplication, decision: 'approve' | 'reject') {
    setBusyId(row.id);
    const res = await leaveApi.decide(row.id, decision);
    setBusyId(null);
    if (!res.ok) {
      setError(t('admin.leave.error.decide'));
      return;
    }
    setPendingItems((prev) => prev.filter((item) => item.id !== row.id));
    if (historyLoaded) {
      setHistoryItems((prev) => [res.body.application, ...prev]);
    }
  }

  function handleRetry() {
    if (tab === 'pending') void loadPending();
    else void loadHistory();
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.leave.title')} subtitle={t('admin.leave.subtitle')} />
        {error ? <ErrorState message={error} onRetry={handleRetry} /> : null}

        <PageSurface className="p-1">
          <div role="tablist" aria-label={t('admin.leave.tab.label')} className="flex gap-1">
            {(['pending', 'history'] as const).map((value) => {
              const selected = tab === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  id={`leave-tab-${value}`}
                  aria-selected={selected}
                  aria-controls={`leave-panel-${value}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTab(value)}
                  className={
                    selected
                      ? 'rounded-md bg-primary-muted px-4 py-2 text-sm font-medium text-primary'
                      : 'rounded-md px-4 py-2 text-sm text-muted-foreground transition-colors duration-[var(--duration-fast)] hover:bg-surface-sunken hover:text-text'
                  }
                >
                  {t(`admin.leave.tab.${value}`)}
                </button>
              );
            })}
          </div>
        </PageSurface>

        <div role="tabpanel" id={`leave-panel-${tab}`} aria-labelledby={`leave-tab-${tab}`}>
          {tab === 'pending' ? (
            <LeaveApplicationsTable
              items={pendingItems}
              loading={pendingLoading}
              emptyMessage={t('admin.leave.empty.pending')}
              search={pendingSearch}
              onSearchChange={setPendingSearch}
              groupBy={groupBy}
              onGroupByChange={setGroupBy}
              mode="pending"
              busyId={busyId}
              onDecide={(row, decision) => void decide(row, decision)}
            />
          ) : (
            <LeaveApplicationsTable
              items={historyItems}
              loading={historyLoading}
              emptyMessage={t('admin.leave.empty.history')}
              search={historySearch}
              onSearchChange={setHistorySearch}
              groupBy={groupBy}
              onGroupByChange={setGroupBy}
              mode="history"
            />
          )}
        </div>
      </PageLayout>
    </AppShell>
  );
}
