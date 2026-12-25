import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { PageSurface } from '../components/PageLayout';
import { StudentSearchField } from '../components/StudentSearchField';
import { formatAnnouncementWhen } from '../lib/announcements-display';
import { rosterApi, type StudentAdmin } from '../lib/roster-api';
import { safetyApi, type AccessList } from '../lib/safety-api';
import { OpenedChatPanel } from './OpenedChatPanel';

/** The chat of a report, passed on from the case. */
export type ChosenChat = { thread_id: string; label: string };

const REASON_MIN = 10;

type Props = { chosen: ChosenChat | null; onClearChosen: () => void };

/** F46 — the principal opens a chat for a written reason; the whole office sees that it happened. */
export function ChatAccessTab({ chosen, onClearChosen }: Props) {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<AccessList | null>(null);
  const [failed, setFailed] = useState<'load' | 'save' | null>(null);
  const [reading, setReading] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await safetyApi.openings();
    setFailed(res.ok ? null : 'load');
    if (res.ok) setList(res.body);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function tell(id: string) {
    const res = await safetyApi.tellFamily(id);
    if (res.ok) void load();
    else setFailed('save');
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">{t('admin.safety.access.intro')}</p>
      {failed ? (
        <ErrorState
          message={t(`admin.safety.error.${failed}`)}
          onRetry={failed === 'load' ? () => void load() : undefined}
        />
      ) : null}
      {list?.is_principal ? (
        <OpenChatForm
          key={chosen?.thread_id ?? 'search'}
          chosen={chosen}
          onClearChosen={onClearChosen}
          onOpened={(id) => {
            onClearChosen();
            setReading(id);
            void load();
          }}
        />
      ) : null}
      {list ? (
        <PageSurface className="p-6">
          <h2 className="text-base font-medium text-text">{t('admin.safety.access.list')}</h2>
          {list.data.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t('admin.safety.access.empty')}</p>
          ) : (
            <ul className="divide-y divide-border">
              {list.data.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="font-medium text-text">
                      {row.student_name ? `${row.student_name} · ${row.subject_name}` : t('admin.safety.access.private')}
                    </p>
                    <p className="text-muted-foreground">
                      {[row.opened_by, formatAnnouncementWhen(row.opened_at, i18n.language)].filter(Boolean).join(' · ')}
                    </p>
                    {row.reason ? <p className="break-words text-text">{row.reason}</p> : null}
                    {row.hidden ? (
                      <span>
                        <Badge tone="warning">{t('admin.safety.access.hidden')}</Badge>
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {row.hidden && list.is_principal ? (
                      <Button variant="secondary" size="sm" onClick={() => void tell(row.id)}>
                        {t('admin.safety.access.tell')}
                      </Button>
                    ) : null}
                    {row.readable ? (
                      <Button variant="secondary" size="sm" onClick={() => setReading(row.id)}>
                        {t('admin.safety.access.read')}
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </PageSurface>
      ) : null}
      {reading ? (
        <OpenedChatPanel
          id={reading}
          onClose={() => {
            setReading(null);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

type FormProps = Props & { onOpened: (id: string) => void };

function OpenChatForm({ chosen, onClearChosen, onOpened }: FormProps) {
  const { t } = useTranslation();
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [studentId, setStudentId] = useState('');
  const [chats, setChats] = useState<{ thread_id: string; subject_name: string }[] | null>(null);
  const [threadId, setThreadId] = useState(chosen?.thread_id ?? '');
  const [reason, setReason] = useState('');
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'load' | 'save' | 'chat' | 'reason' | null>(null);

  useEffect(() => {
    if (chosen) return;
    void rosterApi.listStudents().then(
      (res) => (res.ok ? setStudents(res.body.items) : setError('load')),
      () => setError('load'),
    );
  }, [chosen]);

  useEffect(() => {
    if (!studentId) return;
    let current = true;
    void safetyApi.chatsOf(studentId).then((res) => {
      if (!current) return;
      if (res.ok) setChats(res.body.data);
      else setError('load');
    });
    return () => {
      current = false;
    };
  }, [studentId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!threadId) return setError('chat');
    if (reason.trim().length < REASON_MIN) return setError('reason');
    setSaving(true);
    setError(null);
    const res = await safetyApi.open({ thread_id: threadId, reason: reason.trim(), hidden });
    setSaving(false);
    if (!res.ok) return setError('save');
    setReason('');
    setHidden(false);
    onOpened(res.body.id);
  }

  return (
    <PageSurface className="p-6">
      <form noValidate className="flex max-w-2xl flex-col gap-5" onSubmit={(event) => void submit(event)}>
        <h2 className="text-base font-medium text-text">{t('admin.safety.access.title')}</h2>
        {chosen ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p className="font-medium text-text">{chosen.label}</p>
            <Button type="button" variant="ghost" size="sm" onClick={onClearChosen}>
              {t('admin.safety.access.other')}
            </Button>
          </div>
        ) : (
          <>
            <StudentSearchField
              id="safety-student"
              label={t('admin.safety.col.student')}
              students={students}
              value={studentId}
              onChange={(id) => {
                setStudentId(id);
                setChats(null);
                setThreadId('');
              }}
            />
            {chats?.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('admin.safety.access.noChats')}</p>
            ) : chats ? (
              <FieldSelect
                label={t('admin.safety.access.subject')}
                value={threadId}
                onChange={(id) => {
                  setThreadId(id);
                  setError(null);
                }}
                options={chats.map((c) => ({ value: c.thread_id, label: c.subject_name }))}
              />
            ) : null}
          </>
        )}
        <label className="grid gap-2 text-sm text-text">
          <span className="font-medium">{t('admin.safety.access.reason')}</span>
          <textarea
            className="min-h-24 rounded-md border border-input bg-background px-3 py-2"
            value={reason}
            maxLength={500}
            onChange={(event) => {
              setReason(event.target.value);
              setError(null);
            }}
          />
          <span className="text-muted-foreground">
            {t(hidden ? 'admin.safety.access.reasonHintHidden' : 'admin.safety.access.reasonHint')}
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm text-text">
          <input
            type="checkbox"
            className="mt-0.5 size-4 rounded border-border"
            checked={hidden}
            onChange={(event) => setHidden(event.target.checked)}
          />
          {t('admin.safety.access.hide')}
        </label>
        {error ? <ErrorState message={t(`admin.safety.error.${error}`)} /> : null}
        <div>
          <Button type="submit" disabled={saving}>
            {t('admin.safety.access.open')}
          </Button>
        </div>
      </form>
    </PageSurface>
  );
}
