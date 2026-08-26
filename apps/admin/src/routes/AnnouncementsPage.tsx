import { useCallback, useEffect, useState } from 'react';
import { MessageSquareReply } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import {
  DataTable,
  PageHeader,
  PageLayout,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import type { MeUser } from '../lib/auth-api';
import { announcementsApi, type AdminAnnouncementSummary } from '../lib/announcements-api';
import { rosterApi, type ClassWithDivisions, type StudentAdmin } from '../lib/roster-api';
import { AnnouncementsComposePanel } from './AnnouncementsComposePanel';

type AnnouncementsPageProps = { user: MeUser; onLogout: () => void };

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function audienceScopeLabel(
  row: AdminAnnouncementSummary,
  classes: ClassWithDivisions[],
  students: StudentAdmin[],
  t: (key: string, opts?: Record<string, string>) => string,
) {
  if (row.audience === 'school') return t('admin.announce.audience.school');
  const cls = classes.find((c) => c.id === row.class_id);
  if (row.audience === 'class') {
    return cls ? t('admin.announce.scope.class', { name: cls.name }) : row.class_id ?? '—';
  }
  const div = cls?.divisions.find((d) => d.id === row.division_id);
  if (row.audience === 'division') {
    return div && cls
      ? t('admin.announce.scope.division', { className: cls.name, divisionName: div.name })
      : row.division_id ?? '—';
  }
  const student = students.find((s) => s.id === row.student_id);
  return student ? student.name : row.student_id ?? '—';
}

export function AnnouncementsPage({ user, onLogout }: AnnouncementsPageProps) {
  const { t } = useTranslation();
  const [items, setItems] = useState<AdminAnnouncementSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [correctTarget, setCorrectTarget] = useState<AdminAnnouncementSummary | null | undefined>(undefined);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [students, setStudents] = useState<StudentAdmin[]>([]);

  const loadPage = useCallback(async (cursor?: string | null, append = false) => {
    if (append) setLoadingMore(true);
    else {
      setLoading(true);
      setError(null);
    }
    const res = await announcementsApi.list(cursor);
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

  useEffect(() => {
    void loadPage();
    void rosterApi.listClasses().then((res) => {
      if (res.ok) setClasses(res.body.items);
    });
    void rosterApi.listStudents().then((res) => {
      if (res.ok) setStudents(res.body.items);
    });
  }, [loadPage]);

  const composeOpen = correctTarget !== undefined;

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.announce.title')}
          subtitle={t('admin.announce.subtitle')}
          action={
            <Button onClick={() => setCorrectTarget(null)}>{t('admin.announce.compose')}</Button>
          }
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
        <DataTable>
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.announce.col.title')}</TableHeadCell>
              <TableHeadCell>{t('admin.announce.col.audience')}</TableHeadCell>
              <TableHeadCell>{t('admin.announce.col.published')}</TableHeadCell>
              <TableHeadCell className="w-12">
                <span className="sr-only">{t('admin.announce.rowActions')}</span>
              </TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={4} rows={5} />
            ) : items.length === 0 ? (
              <TableEmptyRow
                colSpan={4}
                message={t('admin.announce.empty')}
                actionLabel={t('admin.announce.compose')}
                onAction={() => setCorrectTarget(null)}
              />
            ) : (
              items.map((row) => (
                <tr key={row.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3 align-top">
                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-text">{row.title}</span>
                      <p className="line-clamp-2 text-sm text-muted-foreground">{row.body}</p>
                      {row.in_reply_to ? (
                        <Badge tone="muted">{t('admin.announce.correction')}</Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top text-sm text-muted-foreground">
                    {audienceScopeLabel(row, classes, students, t)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top text-sm text-muted-foreground">
                    {formatWhen(row.published_at)}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <TableRowActionsMenu
                      triggerLabel={t('admin.announce.actionsFor', { title: row.title })}
                      actions={[
                        {
                          id: 'correct',
                          label: t('admin.announce.correct'),
                          icon: MessageSquareReply,
                          onSelect: () => setCorrectTarget(row),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
        {nextCursor ? (
          <div className="flex justify-center">
            <Button variant="secondary" disabled={loadingMore} onClick={() => void loadPage(nextCursor, true)}>
              {loadingMore ? t('roster.loading') : t('admin.announce.loadMore')}
            </Button>
          </div>
        ) : null}
      </PageLayout>

      {composeOpen ? (
        <AnnouncementsComposePanel
          classes={classes}
          students={students}
          inReplyTo={correctTarget}
          onClose={() => setCorrectTarget(undefined)}
          onPublished={(message) => {
            setCorrectTarget(undefined);
            setSuccess(message);
            void loadPage();
          }}
        />
      ) : null}
    </AppShell>
  );
}
