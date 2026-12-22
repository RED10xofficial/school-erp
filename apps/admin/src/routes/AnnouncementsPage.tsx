import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { PageHeader, PageLayout, PageSurface } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { announcementsApi, type AdminAnnouncementSummary } from '../lib/announcements-api';
import { announcementGroupsApi, type AnnouncementGroup } from '../lib/announcement-groups-api';
import {
  audienceScopeLabel,
  summarizeAnnouncements,
  type AnnounceComposePreset,
} from '../lib/announcements-display';
import { matchesTableSearch } from '../lib/table-search';
import { rosterApi, type ClassWithDivisions, type StudentAdmin, type Teacher } from '../lib/roster-api';
import { AnnouncementsComposePanel } from './AnnouncementsComposePanel';
import { AnnouncementsGroupsTab } from './AnnouncementsGroupsTab';
import { AnnouncementsHistoryTab } from './AnnouncementsHistoryTab';
import { AnnouncementsOverviewTab } from './AnnouncementsOverviewTab';

type AnnouncementsPageProps = { user: MeUser; onLogout: () => void };
type AnnounceTab = 'overview' | 'history' | 'groups';

const LIST_LIMIT = 50;

export function AnnouncementsPage({ user, onLogout }: AnnouncementsPageProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<AnnounceTab>('overview');
  const [items, setItems] = useState<AdminAnnouncementSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  /** Set when another page (Fees → Send fee reminder) opens this one with a message ready. */
  const linkedPreset = (location.state as { compose?: AnnounceComposePreset } | null)?.compose ?? null;
  const [correctTarget, setCorrectTarget] = useState<AdminAnnouncementSummary | null | undefined>(
    linkedPreset ? null : undefined,
  );
  const [composePreset, setComposePreset] = useState<AnnounceComposePreset | null>(linkedPreset);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [groups, setGroups] = useState<AnnouncementGroup[] | null>(null);
  const [groupsFailed, setGroupsFailed] = useState(false);
  const [search, setSearch] = useState('');

  const filteredItems = useMemo(
    () =>
      items.filter((row) =>
        matchesTableSearch(
          search,
          row.title,
          row.body,
          audienceScopeLabel(row, classes, students, teachers, t),
          row.author_display_name,
        ),
      ),
    [classes, items, search, students, teachers, t],
  );

  const stats = useMemo(() => summarizeAnnouncements(items), [items]);

  const loadPage = useCallback(async (cursor?: string | null, append = false) => {
    if (append) setLoadingMore(true);
    else {
      setLoading(true);
      setError(null);
    }
    const res = await announcementsApi.list(cursor, LIST_LIMIT);
    if (!res.ok) {
      setError(t('admin.announce.error.load'));
      setLoading(false);
      setLoadingMore(false);
      return;
    }
    setItems((prev) => (append ? [...prev, ...res.body.data] : res.body.data));
    setNextCursor(res.body.next_cursor);
    setLoading(false);
    setLoadingMore(false);
  }, [t]);

  const loadGroups = useCallback(async () => {
    const res = await announcementGroupsApi.list().catch(() => null);
    setGroupsFailed(!res?.ok);
    if (res?.ok) setGroups(res.body.items);
  }, []);

  useEffect(() => {
    void loadPage();
    void loadGroups();
    void rosterApi.listClasses().then((res) => {
      if (res.ok) setClasses(res.body.items);
    });
    void rosterApi.listStudents().then((res) => {
      if (res.ok) setStudents(res.body.items);
    });
    void rosterApi.listTeachers().then((res) => {
      if (res.ok) setTeachers(res.body.items);
    });
  }, [loadGroups, loadPage]);

  // Forget the preset once used, so a page refresh does not open the panel again.
  useEffect(() => {
    if (linkedPreset) navigate(location.pathname, { replace: true, state: null });
  }, [linkedPreset, location.pathname, navigate]);

  const composeOpen = correctTarget !== undefined;

  function openCompose(preset?: AnnounceComposePreset) {
    setCorrectTarget(null);
    setComposePreset(preset ?? null);
  }

  function openCorrection(row: AdminAnnouncementSummary) {
    setCorrectTarget(row);
    setComposePreset(null);
  }

  function closeCompose() {
    setCorrectTarget(undefined);
    setComposePreset(null);
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.announce.title')}
          subtitle={t('admin.announce.dashboard.subtitle')}
          action={<Button onClick={() => openCompose()}>{t('admin.announce.compose')}</Button>}
        />
        {error ? <ErrorState message={error} onRetry={() => void loadPage()} /> : null}
        {success ? (
          <p
            className="rounded-md border border-success/30 bg-success-muted px-4 py-3 text-sm text-success"
            role="status"
          >
            {success}
          </p>
        ) : null}

        <PageSurface className="p-1">
          <div
            role="tablist"
            aria-label={t('admin.announce.tab.label')}
            className="flex gap-1"
          >
            {(['overview', 'history', 'groups'] as const).map((value) => {
              const selected = tab === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  id={`announce-tab-${value}`}
                  aria-selected={selected}
                  aria-controls={`announce-panel-${value}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTab(value)}
                  className={
                    selected
                      ? 'rounded-md bg-primary-muted px-4 py-2 text-sm font-medium text-primary'
                      : 'rounded-md px-4 py-2 text-sm text-muted-foreground transition-colors duration-[var(--duration-fast)] hover:bg-surface-sunken hover:text-text'
                  }
                >
                  {t(`admin.announce.tab.${value}`)}
                </button>
              );
            })}
          </div>
        </PageSurface>

        <div
          role="tabpanel"
          id={`announce-panel-${tab}`}
          aria-labelledby={`announce-tab-${tab}`}
        >
          {tab === 'overview' ? (
            <AnnouncementsOverviewTab
              loading={loading}
              stats={stats}
              classes={classes}
              students={students}
              teachers={teachers}
              onCompose={openCompose}
              onViewHistory={() => setTab('history')}
            />
          ) : tab === 'groups' ? (
            <AnnouncementsGroupsTab
              groups={groups}
              loadFailed={groupsFailed}
              classes={classes}
              students={students}
              onReload={() => void loadGroups()}
              onAnnounce={(group) => openCompose({ audience: 'custom_group', groupId: group.id })}
            />
          ) : (
            <AnnouncementsHistoryTab
              items={items}
              filteredItems={filteredItems}
              loading={loading}
              loadingMore={loadingMore}
              nextCursor={nextCursor}
              search={search}
              onSearchChange={setSearch}
              classes={classes}
              students={students}
              teachers={teachers}
              onCompose={() => openCompose()}
              onCorrect={openCorrection}
              onLoadMore={() => void loadPage(nextCursor, true)}
            />
          )}
        </div>
      </PageLayout>

      {composeOpen ? (
        <AnnouncementsComposePanel
          classes={classes}
          students={students}
          teachers={teachers}
          groups={groups ?? []}
          inReplyTo={correctTarget}
          preset={composePreset}
          onClose={closeCompose}
          onPublished={(message) => {
            closeCompose();
            setSuccess(message);
            void loadPage();
          }}
        />
      ) : null}
    </AppShell>
  );
}
