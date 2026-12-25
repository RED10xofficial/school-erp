import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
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
import { CollectChildPanel } from './CollectChildPanel';
import type { MeUser } from '../lib/auth-api';
import { meetingDate } from '../lib/meetings-api';
import { pickupsApi, type Pickup, type PickupAction, type PickupStatus, type PickupView } from '../lib/pickups-api';

const COLUMNS = 6;
/** The page stays open at the office desk, so new requests appear by themselves. */
const REFRESH_MS = 60_000;
const KNOWN_ERRORS = ['CLOSED', 'NOT_ALLOWED', 'NOT_FOUND'];

const TONES: Record<PickupStatus, 'success' | 'warning' | 'error' | 'muted'> = {
  pending: 'warning',
  approved: 'success',
  declined: 'error',
  cancelled: 'muted',
  collected: 'success',
};

/** F36 — requests to collect a child before school ends. F53 — and who takes a child home at any time. */
export function PickupsPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<PickupView>('upcoming');
  const current = useRef(view);
  const [rows, setRows] = useState<Pickup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ action: 'decline'; pickup: Pickup } | null>(null);
  /** The child to hand over; null in it: the office looks one up. */
  const [collecting, setCollecting] = useState<{ studentId: string | null } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await pickupsApi.list(view);
    if (current.current !== view) return; // The other list was opened meanwhile.
    if (res.ok) setRows(res.body.data);
    setError(res.ok ? null : 'load');
  }, [view]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function act(pickup: Pickup, action: PickupAction, text = '') {
    setBusy(true);
    const res = await pickupsApi.act(pickup.id, action, text.trim());
    await load();
    setBusy(false);
    setAsking(null);
    if (!res.ok) {
      const code = res.body.error?.code ?? '';
      setError(KNOWN_ERRORS.includes(code) ? code : 'save');
    }
  }

  function status(pickup: Pickup) {
    if (pickup.over && pickup.status === 'pending') return <Badge tone="muted">{t('admin.pickups.status.unanswered')}</Badge>;
    if (pickup.over && pickup.status === 'approved') return <Badge tone="muted">{t('admin.pickups.status.notCollected')}</Badge>;
    return (
      <Badge tone={TONES[pickup.status]}>
        {pickup.collected_at
          ? t('admin.pickups.status.collectedAt', { time: pickup.collected_at })
          : t(`admin.pickups.status.${pickup.status}`)}
      </Badge>
    );
  }

  function actions(pickup: Pickup) {
    if (pickup.over || (pickup.status !== 'pending' && pickup.status !== 'approved')) {
      return <span className="text-muted-foreground">—</span>;
    }
    return (
      <div className="flex flex-col items-end gap-2 2xl:flex-row 2xl:justify-end">
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          aria-label={t('admin.pickups.actionFor', { action: t('admin.pickups.decline'), name: pickup.student_name })}
          onClick={() => {
            setNote('');
            setAsking({ action: 'decline', pickup });
          }}
        >
          {t('admin.pickups.decline')}
        </Button>
        {pickup.status === 'pending' ? (
          <Button
            size="sm"
            disabled={busy || !pickup.allowed}
            aria-label={t('admin.pickups.actionFor', { action: t('admin.pickups.approve'), name: pickup.student_name })}
            onClick={() => void act(pickup, 'approve')}
          >
            {t('admin.pickups.approve')}
          </Button>
        ) : pickup.today ? (
          <Button
            size="sm"
            disabled={busy}
            aria-label={t('admin.pickups.actionFor', { action: t('admin.pickups.collected'), name: pickup.student_name })}
            onClick={() => setCollecting({ studentId: pickup.student_id })}
          >
            {t('admin.pickups.collected')}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.pickups.title')}
          subtitle={t('admin.pickups.subtitle')}
          action={<Button onClick={() => setCollecting({ studentId: null })}>{t('admin.collect.open')}</Button>}
        />
        {error ? (
          <ErrorState
            message={t(`admin.pickups.error.${error}`)}
            onRetry={error === 'load' ? () => void load() : undefined}
          />
        ) : null}
        <div className="flex gap-2" role="group" aria-label={t('admin.pickups.view.label')}>
          {(['upcoming', 'past'] as const).map((value) => (
            <Button
              key={value}
              size="sm"
              variant={view === value ? 'primary' : 'secondary'}
              aria-pressed={view === value}
              onClick={() => {
                if (view === value) return;
                setRows(null);
                current.current = value;
                setView(value);
              }}
            >
              {t(`admin.pickups.view.${value}`)}
            </Button>
          ))}
        </div>
        <DataTable>
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.pickups.col.when')}</TableHeadCell>
              <TableHeadCell>{t('admin.pickups.col.child')}</TableHeadCell>
              <TableHeadCell>{t('admin.pickups.col.guardian')}</TableHeadCell>
              <TableHeadCell>{t('admin.pickups.col.reason')}</TableHeadCell>
              <TableHeadCell>{t('admin.pickups.col.status')}</TableHeadCell>
              <TableHeadCell className="text-right">{t('roster.students.actions')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {rows === null ? (
              error ? null : <TableSkeletonRows columns={COLUMNS} rows={3} />
            ) : rows.length === 0 ? (
              <TableEmptyRow colSpan={COLUMNS} message={t(`admin.pickups.empty.${view}`)} />
            ) : (
              rows.map((pickup) => (
                <tr key={pickup.id}>
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <div className="font-medium text-text">{pickup.time}</div>
                    <div className="text-sm text-muted-foreground">
                      {pickup.today ? t('admin.pickups.today') : meetingDate(pickup.date, i18n.language)}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="font-medium text-text">{pickup.student_name}</div>
                    <div className="text-sm text-muted-foreground">
                      {pickup.class_label} · {pickup.admission_no}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top text-text">
                    {pickup.collected_by || pickup.person_name || pickup.guardian_name}
                    {pickup.person_name && !pickup.walk_in ? (
                      <div className="text-sm text-muted-foreground">
                        {t('admin.pickups.askedBy', { name: pickup.guardian_name })}
                      </div>
                    ) : null}
                    {pickup.guardian_phone && !pickup.walk_in ? (
                      <div className="text-sm text-muted-foreground">{pickup.guardian_phone}</div>
                    ) : null}
                    {!pickup.allowed && !pickup.over && (pickup.status === 'pending' || pickup.status === 'approved') ? (
                      <div className="mt-1">
                        <Badge tone="error">{t('admin.pickups.notAllowed')}</Badge>
                      </div>
                    ) : null}
                  </td>
                  <td className="max-w-xs min-w-36 px-4 py-3 align-top text-text">
                    {pickup.walk_in ? t('admin.pickups.walkIn') : pickup.reason}
                    {pickup.note ? (
                      <div className="text-sm text-muted-foreground">
                        {t('admin.pickups.yourNote', { note: pickup.note })}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 align-top">{status(pickup)}</td>
                  <td className="px-4 py-3 text-right align-top">{actions(pickup)}</td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
      </PageLayout>
      {asking ? (
        <Modal title={t(`admin.pickups.confirm.${asking.action}.title`)} onClose={() => setAsking(null)}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p>
              {t(`admin.pickups.confirm.${asking.action}.body`, {
                child: asking.pickup.student_name,
                class: asking.pickup.class_label,
                guardian: asking.pickup.guardian_name,
              })}
            </p>
            <Input
              label={t('admin.pickups.note')}
              hint={t('admin.pickups.noteHint')}
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="ghost" onClick={() => setAsking(null)}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => void act(asking.pickup, asking.action, note)}
              >
                {t(`admin.pickups.${asking.action}`)}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
      {collecting ? (
        <CollectChildPanel
          studentId={collecting.studentId}
          onClose={() => setCollecting(null)}
          onChanged={() => void load()}
        />
      ) : null}
    </AppShell>
  );
}
