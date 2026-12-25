import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import type { ApiResult } from '../lib/request';
import { meetingDate } from '../lib/meetings-api';
import { saveError, staffLeaveApi, type StaffLeave } from '../lib/staff-leave-api';

/** F40 — approve or reject waiting leave, or end approved leave. */
export function StaffLeaveAnswerPanel({
  leave,
  today,
  onClose,
  onSaved,
}: {
  leave: StaffLeave;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = leave.status === 'pending';
  const started = leave.start < today;
  const { balance } = leave;
  const over = balance?.allowed != null && balance.taken + leave.days > balance.allowed;

  async function run(action: () => Promise<ApiResult<unknown>>) {
    setSaving(true);
    setError(null);
    const res = await action();
    setSaving(false);
    if (res.ok) return onSaved();
    setError(t(saveError(res.body.error?.code)));
  }
  const decide = (approve: boolean) => void run(() => staffLeaveApi.decide(leave.id, approve, note.trim()));

  return (
    <SidePanel
      title={t(pending ? 'admin.staffLeave.answer' : 'admin.staffLeave.end')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={error} /> : null}
          <SidePanelFooter>
            {pending ? (
              <>
                <Button variant="ghost" disabled={saving} onClick={() => decide(false)}>
                  {t('admin.leave.reject')}
                </Button>
                <Button disabled={saving} onClick={() => decide(true)}>
                  {t('admin.leave.approve')}
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" onClick={onClose}>
                  {t('roster.cancel')}
                </Button>
                <Button variant="destructive" disabled={saving} onClick={() => void run(() => staffLeaveApi.end(leave.id))}>
                  {t(started ? 'admin.staffLeave.back' : 'admin.staffLeave.cancel')}
                </Button>
              </>
            )}
          </SidePanelFooter>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1 text-text">
          <p className="font-medium">{leave.teacher_name}</p>
          <p>
            {meetingDate(leave.start, i18n.language)}
            {leave.end > leave.start ? ` – ${meetingDate(leave.end, i18n.language)}` : ''}
          </p>
          <p>
            {t(`staffLeave.type.${leave.type}`)}, {t('admin.staffLeave.schoolDays', { count: leave.days })}
          </p>
          {leave.reason ? <p className="text-muted-foreground">{leave.reason}</p> : null}
        </div>
        {balance ? (
          <p className={over ? 'text-sm text-warning' : 'text-sm text-muted-foreground'}>
            {balance.allowed === null
              ? t('admin.staffLeave.taken', { taken: balance.taken })
              : t(over ? 'admin.staffLeave.over' : 'admin.staffLeave.takenOf', {
                  taken: balance.taken,
                  allowed: balance.allowed,
                })}
          </p>
        ) : null}
        {pending ? (
          <Input
            label={t('admin.staffLeave.note')}
            hint={t('admin.staffLeave.noteHint')}
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
          />
        ) : (
          <p className="text-sm text-text">{t(started ? 'admin.staffLeave.backAsk' : 'admin.staffLeave.cancelAsk')}</p>
        )}
      </div>
    </SidePanel>
  );
}
