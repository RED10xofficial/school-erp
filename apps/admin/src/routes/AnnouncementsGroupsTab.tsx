import { Megaphone, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import {
  DataTable,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { announcementGroupsApi, type AnnouncementGroup } from '../lib/announcement-groups-api';
import type { ClassWithDivisions, StudentAdmin } from '../lib/roster-api';
import { AnnouncementGroupPanel } from './AnnouncementGroupPanel';

const NAMES_SHOWN = 3;

type AnnouncementsGroupsTabProps = {
  /** null while loading. */
  groups: AnnouncementGroup[] | null;
  loadFailed: boolean;
  classes: ClassWithDivisions[];
  students: StudentAdmin[];
  onReload: () => void;
  onAnnounce: (group: AnnouncementGroup) => void;
};

export function AnnouncementsGroupsTab({
  groups,
  loadFailed,
  classes,
  students,
  onReload,
  onAnnounce,
}: AnnouncementsGroupsTabProps) {
  const { t } = useTranslation();
  /** undefined = closed, null = new group. */
  const [editing, setEditing] = useState<AnnouncementGroup | null | undefined>(undefined);
  const [removeFailed, setRemoveFailed] = useState(false);
  const nameById = useMemo(() => new Map(students.map((s) => [s.id, s.name])), [students]);

  function memberSummary(group: AnnouncementGroup) {
    const names = group.student_ids.slice(0, NAMES_SHOWN).map((id) => nameById.get(id) ?? '—');
    const more = group.student_ids.length - names.length;
    return names.join(', ') + (more > 0 ? ` ${t('admin.announce.groups.more', { count: more })}` : '');
  }

  async function remove(group: AnnouncementGroup) {
    if (!window.confirm(t('admin.announce.groups.confirmDelete', { name: group.name }))) return;
    const res = await announcementGroupsApi.remove(group.id).catch(() => null);
    setRemoveFailed(!res?.ok);
    onReload();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">{t('admin.announce.groups.hint')}</p>
        <Button variant="secondary" onClick={() => setEditing(null)}>
          {t('admin.announce.groups.add')}
        </Button>
      </div>
      {loadFailed ? <ErrorState message={t('admin.announce.groups.error.load')} onRetry={onReload} /> : null}
      {removeFailed ? <ErrorState message={t('admin.announce.groups.error.delete')} /> : null}
      {loadFailed ? null : (
        <DataTable>
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.announce.groups.name')}</TableHeadCell>
              <TableHeadCell>{t('admin.announce.groups.members')}</TableHeadCell>
              <TableHeadCell className="w-12">
                <span className="sr-only">{t('admin.announce.rowActions')}</span>
              </TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {groups === null ? (
              <TableSkeletonRows columns={3} rows={3} />
            ) : groups.length === 0 ? (
              <TableEmptyRow
                colSpan={3}
                message={t('admin.announce.groups.empty')}
                actionLabel={t('admin.announce.groups.add')}
                onAction={() => setEditing(null)}
              />
            ) : (
              groups.map((group) => (
                <tr key={group.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3 align-top font-medium text-text">{group.name}</td>
                  <td className="px-4 py-3 align-top text-sm text-muted-foreground">
                    <span className="block text-text">
                      {t('admin.announce.groups.studentCount', { count: group.student_ids.length })}
                    </span>
                    {students.length > 0 ? memberSummary(group) : null}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <TableRowActionsMenu
                      triggerLabel={t('roster.table.openActionsFor', { name: group.name })}
                      actions={[
                        {
                          id: 'announce',
                          label: t('admin.announce.groups.announce'),
                          icon: Megaphone,
                          onSelect: () => onAnnounce(group),
                        },
                        {
                          id: 'edit',
                          label: t('admin.announce.groups.edit'),
                          icon: Pencil,
                          onSelect: () => setEditing(group),
                        },
                        {
                          id: 'delete',
                          label: t('admin.announce.groups.delete'),
                          icon: Trash2,
                          destructive: true,
                          onSelect: () => void remove(group),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
      )}
      {editing !== undefined ? (
        <AnnouncementGroupPanel
          group={editing}
          classes={classes}
          students={students}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            onReload();
          }}
        />
      ) : null}
    </div>
  );
}
