import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { FieldLabel } from '../components/FieldLabel';
import { Input } from '../components/Input';
import { PageSurface } from '../components/PageLayout';
import { copilotApi, type CopilotProposal } from '../lib/ai-api';

/** Codes where the server says for certain that nothing was sent. */
const KNOWN_ERRORS: Record<string, string> = {
  COPILOT_DISABLED: 'disabled',
  RATE_LIMITED: 'rate',
  PROPOSAL_EXPIRED: 'expired',
  NOT_FOUND: 'expired',
  PROPOSAL_CLOSED: 'closed',
  NO_MATCHING_STUDENTS: 'noMatch',
};

/** F24 — a draft the admin can edit. Nothing happens until Approve is pressed. */
export function CopilotProposalCard({ proposal }: { proposal: CopilotProposal }) {
  const { t } = useTranslation();
  const id = useId();
  const { action, draft, reach } = proposal;
  const isEvent = action.type === 'event';
  const isReminder = action.type === 'fee_reminder';

  const [title, setTitle] = useState(draft.title || (isReminder ? t('admin.fees.reminder.title') : ''));
  const [body, setBody] = useState(draft.body || (isReminder ? t('admin.fees.reminder.body') : ''));
  const [start, setStart] = useState(draft.start_date ?? '');
  const [end, setEnd] = useState(draft.end_date ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const scope = [
    action.type === 'announce' && action.audience === 'all_teachers'
      ? t('admin.announce.audience.all_teachers')
      : (action.class_label ?? t('admin.announce.audience.school')),
    isReminder ? t('admin.announce.scope.minDays', { days: action.min_days_overdue }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const heading = isEvent && action.holiday ? 'holiday' : action.type;

  async function approve() {
    if (!title.trim() || (isEvent ? !start || (end !== '' && end < start) : !body.trim())) {
      setError(t(isEvent ? 'admin.copilot.error.requiredEvent' : 'admin.copilot.error.required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await copilotApi.approve(proposal.id, {
        title,
        body,
        ...(isEvent ? { start_date: start, end_date: end || start } : {}),
      });
      if (res.ok) {
        setDone(
          isEvent
            ? t('admin.copilot.done.event')
            : t('admin.copilot.done.sent', { count: res.body.delivered_count ?? 0 }),
        );
        return;
      }
      const code = res.body.error?.code ?? '';
      const key =
        code === 'VALIDATION_ERROR' ? (isEvent ? 'requiredEvent' : 'required') : (KNOWN_ERRORS[code] ?? 'approve');
      setError(t(`admin.copilot.error.${key}`));
    } catch {
      setError(t('admin.copilot.error.approve'));
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    setBusy(true);
    setError(null);
    const res = await copilotApi.reject(proposal.id).catch(() => null);
    setBusy(false);
    const code = res && !res.ok ? res.body.error?.code : undefined;
    // An expired draft can no longer be sent, so it is as good as discarded.
    if (res?.ok || code === 'NOT_FOUND' || code === 'PROPOSAL_EXPIRED') setDone(t('admin.copilot.done.rejected'));
    else setError(t(code === 'PROPOSAL_CLOSED' ? 'admin.copilot.error.closed' : 'admin.copilot.error.save'));
  }

  return (
    <PageSurface className="flex w-full max-w-2xl flex-col gap-4 p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-medium text-text">{t(`admin.copilot.proposal.${heading}`)}</h2>
        <p className="text-sm text-text">{t('admin.copilot.proposal.for', { scope })}</p>
        {reach && !done ? (
          <p className="text-sm text-muted-foreground">{t('admin.copilot.proposal.reach', reach)}</p>
        ) : null}
      </div>

      {done ? (
        <>
          <p className="text-sm font-medium text-text">{title}</p>
          <p className="text-sm text-text" role="status">
            {done}
          </p>
        </>
      ) : (
        <>
          <Input
            id={`${id}-title`}
            label={t('admin.calendar.field.title')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
          />
          {isEvent ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <DatePickerField
                id={`${id}-start`}
                label={t('admin.calendar.field.startDate')}
                value={start}
                onChange={(value) => {
                  setStart(value);
                  if (!end || end < value) setEnd(value);
                }}
              />
              <DatePickerField
                id={`${id}-end`}
                label={t('admin.calendar.field.endDate')}
                value={end}
                onChange={setEnd}
              />
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <FieldLabel
              htmlFor={`${id}-body`}
              label={t(isEvent ? 'admin.calendar.field.body' : 'admin.copilot.proposal.message')}
              required={!isEvent}
            />
            <textarea
              id={`${id}-body`}
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={isEvent ? 4000 : 8000}
            />
          </div>
          {error ? (
            <p className="text-sm text-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void approve()}>
              {t(isEvent ? 'admin.copilot.proposal.approveEvent' : 'admin.copilot.proposal.approveSend')}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void discard()}>
              {t('admin.copilot.proposal.reject')}
            </Button>
          </div>
        </>
      )}
    </PageSurface>
  );
}
