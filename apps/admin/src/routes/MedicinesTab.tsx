import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import { SidePanelFooter } from '../components/SidePanel';
import { DataTable, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { schoolDateTime } from '../lib/announcements-display';
import { childHealthApi, saveError, type Dose, type MedicineToday } from '../lib/child-health-api';
import { meetingDate } from '../lib/meetings-api';
import { ChildCell } from './ChildCell';

const COLUMNS = 5;
/** The page stays open at the office desk. */
const REFRESH_MS = 60_000;

export function MedicinesTab() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<MedicineToday[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [giving, setGiving] = useState<MedicineToday | null>(null);
  const [removing, setRemoving] = useState<{ row: MedicineToday; dose: Dose } | null>(null);

  const load = useCallback(async () => {
    const res = await childHealthApi.medicines();
    if (res.ok) setRows(res.body.data);
    return res.ok;
  }, []);

  useEffect(() => {
    const refresh = () => void load().then((ok) => setError(ok ? null : 'admin.health.error.load'));
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function remove(row: MedicineToday, dose: Dose) {
    setRemoving(null);
    const res = await childHealthApi.removeDose(row.id, dose.id);
    const loaded = await load();
    setError(res.ok ? (loaded ? null : 'admin.health.error.load') : saveError(res.body.error?.code));
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? <ErrorState message={t(error)} onRetry={error.endsWith('load') ? () => void load().then((ok) => ok && setError(null)) : undefined} /> : null}
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.pickups.col.child')}</TableHeadCell>
            <TableHeadCell>{t('admin.health.medicine')}</TableHeadCell>
            <TableHeadCell>{t('admin.health.permission')}</TableHeadCell>
            <TableHeadCell>{t('admin.health.givenToday')}</TableHeadCell>
            <TableHeadCell className="text-right">{t('roster.students.actions')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {rows === null ? (
            error ? null : <TableSkeletonRows columns={COLUMNS} rows={3} />
          ) : rows.length === 0 ? (
            <TableEmptyRow colSpan={COLUMNS} message={t('admin.health.medicines.empty')} />
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <td className="min-w-40 px-4 py-3 align-top">
                  <ChildCell child={row} />
                  {row.allergies ? <Allergies text={row.allergies} /> : null}
                </td>
                <td className="max-w-xs min-w-40 px-4 py-3 align-top text-text">
                  <div className="font-medium">{row.name}</div>
                  <div>
                    {row.dose}, {row.when}
                  </div>
                  {row.note ? <div className="text-sm text-muted-foreground">{row.note}</div> : null}
                </td>
                <td className="px-4 py-3 align-top text-text">
                  {row.guardian_name}
                  {row.guardian_phone ? <div className="text-sm text-muted-foreground">{row.guardian_phone}</div> : null}
                  <div className="text-sm text-muted-foreground">
                    {t('admin.health.until', { date: meetingDate(row.end, i18n.language) })}
                  </div>
                  {row.allowed ? null : <Badge tone="error">{t('admin.health.notAllowed')}</Badge>}
                </td>
                <td className="px-4 py-3 align-top text-text">
                  {row.given_today.length === 0 ? (
                    <span className="text-muted-foreground">{t('admin.health.notYet')}</span>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {row.given_today.map((dose) => (
                        <li key={dose.id}>
                          <Badge tone="success">{dose.time}</Badge>
                          <button
                            type="button"
                            className="ml-2 min-h-touch text-sm text-primary hover:underline"
                            aria-label={t('admin.health.removeDoseFor', { time: dose.time, name: row.student_name })}
                            onClick={() => setRemoving({ row, dose })}
                          >
                            {t('admin.health.removeDose')}
                          </button>
                          {dose.note ? <div className="text-sm text-muted-foreground">{dose.note}</div> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td className="px-4 py-3 text-right align-top">
                  {row.state === 'stopped' ? (
                    <Badge tone="muted">{t('admin.health.state.stopped')}</Badge>
                  ) : (
                    <Button
                      size="sm"
                      disabled={!row.allowed}
                      aria-label={t('admin.pickups.actionFor', { action: t('admin.health.record'), name: row.student_name })}
                      onClick={() => setGiving(row)}
                    >
                      {t('admin.health.recordShort')}
                    </Button>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
      {giving ? (
        <DoseDialog
          row={giving}
          onClose={() => setGiving(null)}
          onDone={async (message) => {
            const loaded = await load();
            setError(message ?? (loaded ? null : 'admin.health.error.load'));
            setGiving(null);
          }}
        />
      ) : null}
      {removing ? (
        <Modal title={t('admin.health.removeDose.title')} onClose={() => setRemoving(null)}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p>
              {t('admin.health.removeDose.body', {
                child: removing.row.student_name,
                medicine: removing.row.name,
                time: removing.dose.time,
              })}
            </p>
            <SidePanelFooter>
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                {t('common.cancel')}
              </Button>
              <Button variant="destructive" onClick={() => void remove(removing.row, removing.dose)}>
                {t('admin.health.removeDose')}
              </Button>
            </SidePanelFooter>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function Allergies({ text }: { text: string }) {
  const { t } = useTranslation();
  return <p className="mt-1 text-sm font-medium text-error">{t('admin.health.allergyIs', { text })}</p>;
}

function DoseDialog({
  row,
  onClose,
  onDone,
}: {
  row: MedicineToday;
  onClose: () => void;
  /** With the key of a message when the list on screen was out of date. */
  onDone: (error?: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [time, setTime] = useState(() => schoolDateTime().slice(11));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!time || time > schoolDateTime().slice(11)) return setError(t('admin.health.error.BAD_TIME'));
    setSaving(true);
    const res = await childHealthApi.addDose(row.id, { time, note: note.trim(), seen: row.given_today.length });
    const code = res.ok ? '' : res.body.error?.code;
    if (res.ok || code === 'CHANGED' || code === 'CLOSED' || code === 'NOT_ALLOWED') {
      return void (await onDone(res.ok ? undefined : saveError(code)));
    }
    setSaving(false);
    setError(t(saveError(code)));
  }

  return (
    <Modal title={t('admin.health.record')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="text-sm text-text">
          <p className="font-medium">
            {row.student_name}, {row.class_label}
          </p>
          <p>
            {row.name}: {row.dose}, {row.when}
          </p>
          {row.note ? <p className="text-muted-foreground">{row.note}</p> : null}
          {row.allergies ? <Allergies text={row.allergies} /> : null}
        </div>
        {row.given_today.length > 0 ? (
          <p className="rounded-md bg-warning-muted px-3 py-2 text-sm text-warning" role="status">
            {t('admin.health.alreadyGiven', { times: row.given_today.map((d) => d.time).join(', ') })}
          </p>
        ) : null}
        <Input
          id="dose-time"
          type="time"
          label={t('admin.health.timeGiven')}
          value={time}
          error={error}
          required
          onChange={(e) => (setTime(e.target.value), setError(null))}
        />
        <Input
          id="dose-note"
          label={t('admin.health.noteToParents')}
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
        />
        <SidePanelFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={saving} onClick={() => void save()}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      </div>
    </Modal>
  );
}
