import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { calendarApi, type CalendarEvent, type EventReplies, type ReplyRow } from '../lib/calendar-api';
import { printHtml } from '../lib/print-html';

const PAGE = 50;
const ANSWERS = ['yes', 'no', 'none'] as const;
const TONE = { yes: 'success', no: 'error', none: 'muted' } as const;
const answerOf = (row: ReplyRow) => row.answer ?? 'none';

/** F43 — who said yes, who said no, and who has not answered. */
export function CalendarRepliesPanel({
  event,
  onClose,
  onBack,
}: {
  event: CalendarEvent;
  onClose: () => void;
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [report, setReport] = useState<EventReplies | null>(null);
  const [error, setError] = useState<'load' | 'print' | null>(null);
  const [answer, setAnswer] = useState('');
  const [klass, setKlass] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const res = await calendarApi.replies(event.id).catch(() => null);
    if (res?.ok) setReport(res.body);
    else setError('load');
  }, [event.id]);

  useEffect(() => void load(), [load]);

  async function print(language: 'en' | 'ml') {
    setBusy(true);
    setError(null);
    const res = await calendarApi.repliesPage(event.id, language).catch(() => null);
    setBusy(false);
    if (res?.ok) printHtml(res.body.html);
    else setError('print');
  }

  const classes = [...new Set(report?.rows.map((r) => r.class_label))];
  const rows = (report?.rows ?? []).filter((r) => !klass || r.class_label === klass);
  const shown = rows.filter((r) => !answer || answerOf(r) === answer);
  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language === 'ml' ? 'ml-IN' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    });

  function detail(r: ReplyRow): string {
    if (r.answered_at) return t('admin.calendar.replies.by', { name: r.answered_by, when: when(r.answered_at) });
    if (r.paused) return t('admin.calendar.replies.paused');
    return r.outdated ? t('admin.calendar.replies.outdated') : '';
  }

  return (
    <SidePanel
      title={t('admin.calendar.replies.title')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error === 'print' ? <ErrorState message={t('admin.calendar.replies.error.print')} /> : null}
          <SidePanelFooter>
            <Button variant="ghost" onClick={onBack}>
              {t('admin.certificates.back')}
            </Button>
            <Button variant="secondary" disabled={busy || !report?.rows.length} onClick={() => void print('ml')}>
              {t('admin.certificates.printMl')}
            </Button>
            <Button disabled={busy || !report?.rows.length} onClick={() => void print('en')}>
              {t('admin.certificates.printEn')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="font-medium text-text">{event.title}</p>
        {error === 'load' ? (
          <ErrorState message={t('admin.calendar.replies.error.load')} onRetry={() => void load()} />
        ) : !report ? (
          <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
        ) : report.expired ? (
          <p className="text-sm text-muted-foreground">{t('admin.calendar.replies.expired')}</p>
        ) : (
          <>
            <dl className="flex flex-wrap gap-x-10 gap-y-4" role="status">
              {ANSWERS.map((value) => (
                <div key={value}>
                  <dt className="text-sm text-muted-foreground">{t(`calendar.answer.${value}`)}</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums text-text">
                    {rows.filter((r) => answerOf(r) === value).length}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-3 sm:grid-cols-2">
              <FieldSelect
                label={t('admin.announce.readers.show')}
                required={false}
                value={answer}
                placeholder={t('admin.announce.readers.show.all')}
                onChange={(value) => {
                  setAnswer(value);
                  setLimit(PAGE);
                }}
                options={ANSWERS.map((value) => ({ value, label: t(`calendar.answer.${value}`) }))}
              />
              {classes.length > 1 ? (
                <FieldSelect
                  label={t('admin.calendar.field.class')}
                  required={false}
                  value={klass}
                  placeholder={t('admin.calendar.question.allClasses')}
                  onChange={(value) => {
                    setKlass(value);
                    setLimit(PAGE);
                  }}
                  options={classes.map((label) => ({ value: label, label }))}
                />
              ) : null}
            </div>
            {shown.length === 0 ? (
              <p className="text-sm text-text">{t('admin.calendar.replies.nobody')}</p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {shown.slice(0, limit).map((r) => (
                  <li key={r.student_id} className="flex items-start justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-text">
                        {r.name}
                        <span className="font-normal text-muted-foreground">, {r.class_label}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">{detail(r)}</p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap">
                      <Badge tone={TONE[answerOf(r)]}>{t(`calendar.answer.${answerOf(r)}`)}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {shown.length > limit ? (
              <Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>
                {t('admin.announce.loadMore')}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </SidePanel>
  );
}
