import { Eye, MessageSquareReply, Pin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { FileList } from '../components/FileList';
import {
  DataTable,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { TableSearch } from '../components/TableSearch';
import type { AdminAnnouncementSummary } from '../lib/announcements-api';
import { audienceScopeLabel, formatAnnouncementWhen } from '../lib/announcements-display';
import type { ClassWithDivisions, StudentAdmin, Teacher } from '../lib/roster-api';

type AnnouncementsHistoryTabProps = {
  items: AdminAnnouncementSummary[];
  filteredItems: AdminAnnouncementSummary[];
  loading: boolean;
  loadingMore: boolean;
  nextCursor: string | null;
  search: string;
  onSearchChange: (value: string) => void;
  classes: ClassWithDivisions[];
  students: StudentAdmin[];
  teachers: Teacher[];
  onCompose: () => void;
  onCorrect: (row: AdminAnnouncementSummary) => void;
  onReaders: (row: AdminAnnouncementSummary) => void;
  onPin: (row: AdminAnnouncementSummary) => void;
  onLoadMore: () => void;
};

export function AnnouncementsHistoryTab({
  items,
  filteredItems,
  loading,
  loadingMore,
  nextCursor,
  search,
  onSearchChange,
  classes,
  students,
  teachers,
  onCompose,
  onCorrect,
  onReaders,
  onPin,
  onLoadMore,
}: AnnouncementsHistoryTabProps) {
  const { t, i18n } = useTranslation();

  return (
    <div className="flex flex-col gap-4">
      {!loading && items.length > 0 ? (
        <TableSearch
          id="announcements-search"
          value={search}
          onChange={onSearchChange}
          label={t('roster.table.searchLabel')}
          placeholder={t('admin.announce.searchPlaceholder')}
        />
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
              onAction={onCompose}
            />
          ) : filteredItems.length === 0 ? (
            <TableEmptyRow colSpan={4} message={t('roster.table.noMatches')} />
          ) : (
            filteredItems.map((row) => (
              <tr key={row.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 align-top">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-text">{row.title}</span>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{row.body}</p>
                    <FileList files={row.files} />
                    <div className="flex flex-wrap gap-2 empty:hidden">
                      {row.pinned_until ? <Badge>{t('admin.announce.badge.pinned')}</Badge> : null}
                      {row.needs_ack ? <Badge tone="muted">{t('admin.announce.badge.needsAck')}</Badge> : null}
                      {row.in_reply_to ? <Badge tone="muted">{t('admin.announce.correction')}</Badge> : null}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 align-top text-sm text-muted-foreground">
                  {audienceScopeLabel(row, classes, students, teachers, t)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 align-top text-sm text-muted-foreground">
                  {formatAnnouncementWhen(row.published_at, i18n.language)}
                </td>
                <td className="px-4 py-3 align-top">
                  <TableRowActionsMenu
                    triggerLabel={t('admin.announce.actionsFor', { title: row.title })}
                    actions={[
                      {
                        id: 'readers',
                        label: t('admin.announce.readers.title'),
                        icon: Eye,
                        onSelect: () => onReaders(row),
                      },
                      {
                        id: 'pin',
                        label: t(row.pinned_until ? 'admin.announce.pin.change' : 'admin.announce.pin.title'),
                        icon: Pin,
                        onSelect: () => onPin(row),
                      },
                      {
                        id: 'correct',
                        label: t('admin.announce.correct'),
                        icon: MessageSquareReply,
                        onSelect: () => onCorrect(row),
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
          <Button variant="secondary" disabled={loadingMore} onClick={onLoadMore}>
            {loadingMore ? t('roster.loading') : t('admin.announce.loadMore')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
