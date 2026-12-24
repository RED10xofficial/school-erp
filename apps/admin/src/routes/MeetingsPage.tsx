import { useCallback, useEffect, useState } from 'react';
import { Ban, Eye, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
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
import { meetingDate, meetingsApi, type MeetingRow } from '../lib/meetings-api';
import { rosterApi } from '../lib/roster-api';
import { MeetingFormPanel, type DivisionOption } from './MeetingFormPanel';

const COLUMNS = 6;

/** F35 — parent–teacher meetings: when they are, for which classes, and how many slots are booked. */
export function MeetingsPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [rows, setRows] = useState<MeetingRow[] | null>(null);
  const [divisions, setDivisions] = useState<DivisionOption[]>([]);
  const [error, setError] = useState<'load' | 'cancel' | null>(null);
  const [form, setForm] = useState<'new' | MeetingRow | null>(null);
  const [cancelling, setCancelling] = useState<MeetingRow | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const [meetings, classes] = await Promise.all([
      meetingsApi.list(),
      rosterApi.listClasses().catch(() => null),
    ]);
    if (!meetings.ok || !classes?.ok) {
      setError('load');
      return;
    }
    setRows(meetings.body.data);
    setDivisions(
      classes.body.items.flatMap((k) => k.divisions.map((d) => ({ value: d.id, label: `${k.name} ${d.name}` }))),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancel(meeting: MeetingRow) {
    setBusy(true);
    const res = await meetingsApi.cancel(meeting.id);
    setBusy(false);
    setCancelling(null);
    await load();
    if (!res.ok) setError('cancel');
  }

  function classesLabel(meeting: MeetingRow) {
    const labels = meeting.division_ids.map((id) => divisions.find((d) => d.value === id)?.label ?? '');
    return labels.length > 3 ? t('admin.meetings.classCount', { classes: labels.length }) : labels.join(', ');
  }

  function status(meeting: MeetingRow) {
    if (meeting.status === 'cancelled') return <Badge tone="error">{t('admin.meetings.status.cancelled')}</Badge>;
    if (meeting.over) return <Badge tone="muted">{t('admin.meetings.status.past')}</Badge>;
    return <Badge tone="success">{t('admin.meetings.status.open')}</Badge>;
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.meetings.title')}
          subtitle={t('admin.meetings.subtitle')}
          action={<Button onClick={() => setForm('new')}>{t('admin.meetings.add')}</Button>}
        />
        {error ? (
          <ErrorState
            message={t(`admin.meetings.error.${error}`)}
            onRetry={error === 'load' ? () => void load() : undefined}
          />
        ) : null}
        <DataTable>
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.meetings.field.title')}</TableHeadCell>
              <TableHeadCell>{t('admin.meetings.col.when')}</TableHeadCell>
              <TableHeadCell>{t('admin.meetings.field.classes')}</TableHeadCell>
              <TableHeadCell>{t('admin.meetings.col.booked')}</TableHeadCell>
              <TableHeadCell>{t('admin.meetings.col.status')}</TableHeadCell>
              <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {rows === null ? (
              error ? null : <TableSkeletonRows columns={COLUMNS} rows={3} />
            ) : rows.length === 0 ? (
              <TableEmptyRow
                colSpan={COLUMNS}
                message={t('admin.meetings.empty')}
                actionLabel={t('admin.meetings.add')}
                onAction={() => setForm('new')}
              />
            ) : (
              rows.map((meeting) => {
                const closed = meeting.status === 'cancelled' || meeting.over;
                return (
                  <tr key={meeting.id}>
                    <td className="px-4 py-3">
                      <Link
                        to={`/admin/meetings/${meeting.id}`}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {meeting.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-text">
                      {meetingDate(meeting.date, i18n.language)}
                      <div className="text-sm text-muted-foreground">
                        {meeting.start}–{meeting.end}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-text">{classesLabel(meeting)}</td>
                    <td className="px-4 py-3 text-text">{meeting.booked}</td>
                    <td className="px-4 py-3">{status(meeting)}</td>
                    <td className="px-4 py-3 text-center">
                      <TableRowActionsMenu
                        triggerLabel={t('roster.table.openActionsFor', { name: meeting.title })}
                        triggerTitle={t('roster.table.openActions')}
                        actions={[
                          {
                            id: 'view',
                            label: t('admin.meetings.view'),
                            icon: Eye,
                            onSelect: () => navigate(`/admin/meetings/${meeting.id}`),
                          },
                          {
                            id: 'edit',
                            label: t('admin.meetings.edit'),
                            icon: Pencil,
                            disabled: closed,
                            onSelect: () => setForm(meeting),
                          },
                          {
                            id: 'cancel',
                            label: t('admin.meetings.cancel'),
                            icon: Ban,
                            destructive: true,
                            disabled: closed,
                            onSelect: () => setCancelling(meeting),
                          },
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
      {form ? (
        <MeetingFormPanel
          meeting={form === 'new' ? undefined : form}
          divisions={divisions}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            void load();
          }}
        />
      ) : null}
      {cancelling ? (
        <Modal title={t('admin.meetings.confirm.title')} onClose={() => setCancelling(null)}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p>
              {cancelling.booked > 0
                ? t('admin.meetings.confirm.booked', { name: cancelling.title, booked: cancelling.booked })
                : t('admin.meetings.confirm.empty', { name: cancelling.title })}
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="ghost" onClick={() => setCancelling(null)}>
                {t('admin.meetings.confirm.back')}
              </Button>
              <Button variant="destructive" disabled={busy} onClick={() => void cancel(cancelling)}>
                {t('admin.meetings.cancel')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </AppShell>
  );
}
