import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldLabel } from '../components/FieldLabel';
import { PageHeader, PageLayout, PageSurface } from '../components/PageLayout';
import { copilotApi, type AiSettings, type CopilotReply, type CopilotTopic } from '../lib/ai-api';
import type { MeUser } from '../lib/auth-api';
import { CopilotProposalCard } from './CopilotProposalCard';

type CopilotPageProps = { user: MeUser; onLogout: () => void };
type Entry = { id: number; message: string; reply: CopilotReply | null; error: string | null };

const QUESTIONS = ['attendance', 'leave', 'fees', 'bus'] as const;
const TASKS = ['announce', 'remind', 'holiday'] as const;
const TOPIC_PAGE: Record<CopilotTopic, string> = {
  attendance_today: '/admin/attendance',
  pending_leave: '/admin/leave',
  overdue_fees: '/admin/fees',
  bus_requests: '/admin/bus',
};
const ERRORS: Record<string, string> = { COPILOT_DISABLED: 'disabled', RATE_LIMITED: 'rate' };

/** F24 — chat for the office. The conversation lives only on this page and is not saved. */
export function CopilotPage({ user, onLogout }: CopilotPageProps) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  const load = useCallback(async () => {
    setError(null);
    const res = await copilotApi.settings().catch(() => null);
    if (res?.ok) setSettings(res.body);
    else setError(t('admin.copilot.error.load'));
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (entries.length) endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [entries]);

  async function toggle(enabled: boolean) {
    setSaving(true);
    setError(null);
    const res = await copilotApi.setEnabled(enabled).catch(() => null);
    setSaving(false);
    if (res?.ok) setSettings(res.body);
    else setError(t('admin.copilot.error.save'));
  }

  async function ask(raw: string) {
    const message = raw.trim();
    if (!message || asking) return;
    const id = nextId.current++;
    const finish = (patch: Partial<Entry>) =>
      setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    setEntries((list) => [...list, { id, message, reply: null, error: null }]);
    setText('');
    setAsking(true);
    const res = await copilotApi.ask(message).catch(() => null);
    setAsking(false);
    if (res?.ok) {
      finish({ reply: res.body });
      return;
    }
    setText(message);
    finish({ error: t(`admin.copilot.error.${ERRORS[res?.body.error?.code ?? ''] ?? 'generic'}`) });
  }

  const ready = settings?.enabled === true && settings.provider != null;

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.copilot.title')} subtitle={t('admin.copilot.subtitle')} />
        {error ? <ErrorState message={error} onRetry={load} /> : null}

        {settings ? (
          <PageSurface className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="flex items-center gap-2 text-base font-medium text-text">
                {t('admin.copilot.switch')}
                <Badge tone={settings.enabled ? 'success' : 'muted'}>
                  {t(settings.enabled ? 'admin.copilot.on' : 'admin.copilot.off')}
                </Badge>
              </p>
              <p className="text-sm text-muted-foreground">
                {t(settings.provider ? 'admin.copilot.demoProvider' : 'admin.copilot.noProvider')}
              </p>
            </div>
            <Button
              variant={settings.enabled ? 'secondary' : 'default'}
              disabled={saving}
              onClick={() => void toggle(!settings.enabled)}
            >
              {t(settings.enabled ? 'admin.copilot.turnOff' : 'admin.copilot.turnOn')}
            </Button>
          </PageSurface>
        ) : null}

        {settings && !ready ? (
          settings.provider ? <p className="text-sm text-muted-foreground">{t('admin.copilot.offHint')}</p> : null
        ) : null}

        {ready ? (
          <>
            <div className="flex flex-col gap-6" role="log" aria-label={t('admin.copilot.log')}>
              {entries.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('admin.copilot.empty')}</p>
              ) : null}
              {entries.map((entry) => (
                <div key={entry.id} className="flex flex-col gap-3">
                  <p className="max-w-2xl self-end whitespace-pre-wrap break-words rounded-md bg-secondary px-4 py-3 text-sm text-secondary-foreground">
                    <span className="sr-only">{t('admin.copilot.you')}: </span>
                    {entry.message}
                  </p>
                  <div className="flex flex-col items-start gap-2">
                    <span className="sr-only">{t('admin.copilot.copilot')}: </span>
                    {entry.reply ? (
                      <Reply reply={entry.reply} />
                    ) : (
                      <p className={entry.error ? 'text-sm text-error' : 'text-sm text-muted-foreground'}>
                        {entry.error ?? t('admin.copilot.working')}
                      </p>
                    )}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>

            <form
              className="flex flex-col gap-3"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                void ask(text);
              }}
            >
              <div className="flex flex-wrap gap-2">
                {QUESTIONS.map((key) => (
                  <Button
                    key={key}
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={asking}
                    onClick={() => void ask(t(`admin.copilot.chip.${key}`))}
                  >
                    {t(`admin.copilot.chip.${key}`)}
                  </Button>
                ))}
                {TASKS.map((key) => (
                  <Button
                    key={key}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setText(t(`admin.copilot.chip.${key}`));
                      inputRef.current?.focus();
                    }}
                  >
                    {t(`admin.copilot.chip.${key}`).replace(/:\s*$/, '')}…
                  </Button>
                ))}
              </div>
              <FieldLabel htmlFor="copilot-input" label={t('admin.copilot.input')} />
              <textarea
                id="copilot-input"
                ref={inputRef}
                className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                placeholder={t('admin.copilot.placeholder')}
                aria-describedby="copilot-hint"
                value={text}
                maxLength={8000}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  // Enter also confirms a word in Malayalam keyboards; that must not send.
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void ask(text);
                  }
                }}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p id="copilot-hint" className="min-w-0 flex-1 text-sm text-muted-foreground">
                  {t('admin.copilot.hint')}
                </p>
                <Button type="submit" disabled={asking || !text.trim()}>
                  {t('admin.copilot.send')}
                </Button>
              </div>
            </form>
          </>
        ) : null}
      </PageLayout>
    </AppShell>
  );
}

function Reply({ reply }: { reply: CopilotReply }) {
  const { t } = useTranslation();
  if (reply.kind === 'proposal') return <CopilotProposalCard proposal={reply.proposal} />;
  if (reply.kind === 'clarify') {
    return <p className="max-w-2xl text-sm text-text">{t(`admin.copilot.clarify.${reply.reason}`)}</p>;
  }
  return (
    <>
      <p className="max-w-2xl text-sm text-text">
        {t(`admin.copilot.answer.${reply.topic}`, {
          ...reply.data,
          scope: reply.class_label ?? t('admin.announce.audience.school'),
        })}
      </p>
      <Link className="text-sm font-medium text-primary underline-offset-4 hover:underline" to={TOPIC_PAGE[reply.topic]}>
        {t(`admin.copilot.open.${reply.topic}`)}
      </Link>
    </>
  );
}
