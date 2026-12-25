import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PersonPhoto } from '../components/PersonPhoto';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { StudentSearchField } from '../components/StudentSearchField';
import { pickupsApi, type Collector, type Collectors } from '../lib/pickups-api';
import type { ApiResult } from '../lib/request';
import { rosterApi, type StudentAdmin } from '../lib/roster-api';

const KNOWN_ERRORS = ['NOT_ALLOWED', 'BLOCKED', 'ALREADY', 'TOO_MANY'];

type Asking =
  | { action: 'collect'; who: Collector; name: string }
  | { action: 'removePerson' | 'removeNote'; id: string; name: string };

/** F53 — who may collect a child, who must not, and the record that the child has left. */
export function CollectChildPanel({
  studentId: firstStudentId,
  onClose,
  onChanged,
}: {
  /** From an early pickup request; without it, the office looks up the child. */
  studentId: string | null;
  onClose: () => void;
  /** Also when a call was refused: the list behind may be out of date. */
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [studentId, setStudentId] = useState(firstStudentId ?? '');
  const shown = useRef(studentId);
  const [view, setView] = useState<Collectors | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (firstStudentId) return;
    void rosterApi.listStudents().then((res) => {
      if (res.ok) setStudents(res.body.items.filter((s) => s.status === 'active'));
      else setError('load');
    });
  }, [firstStudentId]);

  const load = useCallback(async (id: string) => {
    const res = await pickupsApi.collectors(id);
    if (shown.current !== id) return; // Another child was chosen meanwhile.
    if (res.ok) setView(res.body);
    else setError('load');
  }, []);

  // StudentSearchField calls this from an effect, so it must stay the same function.
  const choose = useCallback(
    (id: string) => {
      shown.current = id;
      setStudentId(id);
      setView(null);
      setAsking(null);
      setError(null);
      if (id) void load(id);
    },
    [load],
  );
  useEffect(() => {
    if (firstStudentId) void load(firstStudentId);
  }, [firstStudentId, load]);

  async function run(call: Promise<ApiResult<unknown>>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const res = await call;
    await load(studentId);
    onChanged();
    setBusy(false);
    setAsking(null);
    if (!res.ok) {
      const code = res.body.error?.code ?? '';
      setError(KNOWN_ERRORS.includes(code) ? code : 'save');
    }
    return res.ok;
  }

  async function confirm() {
    if (!asking) return;
    if (asking.action === 'collect') await run(pickupsApi.collect(studentId, asking.who));
    else if (asking.action === 'removePerson') await run(pickupsApi.removePerson(studentId, asking.id));
    else await run(pickupsApi.removeBlocked(studentId, asking.id));
  }

  const request = view?.today.request;

  function person(who: Collector, row: { name: string; phone: string; allowed: boolean; blocked: boolean }, detail: string) {
    return (
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="font-medium text-text">{row.name}</span>
        <span className="text-muted-foreground">{detail}</span>
        {row.phone ? <span className="text-text">{row.phone}</span> : null}
        {request?.collector_id === who.id ? (
          <Badge tone="success">{t('admin.collect.expected', { time: request.time })}</Badge>
        ) : null}
        {row.blocked ? (
          <Badge tone="error">{t('admin.collect.blockedName')}</Badge>
        ) : !row.allowed ? (
          <Badge tone="error">{t('admin.pickups.notAllowed')}</Badge>
        ) : view?.today.collected ? null : (
          <Button
            size="sm"
            disabled={busy}
            aria-label={t('admin.collect.handOverTo', { name: row.name })}
            onClick={() => setAsking({ action: 'collect', who, name: row.name })}
          >
            {t('admin.collect.handOver')}
          </Button>
        )}
      </div>
    );
  }

  const footer =
    asking && view ? (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text" role="alert">
          {t(`admin.collect.confirm.${asking.action}`, { name: asking.name, child: view.student_name, class: view.class_label })}
        </p>
        <SidePanelFooter>
          <Button variant="ghost" onClick={() => setAsking(null)}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={asking.action === 'collect' ? 'primary' : 'destructive'}
            disabled={busy}
            onClick={() => void confirm()}
          >
            {t(asking.action === 'collect' ? 'admin.pickups.collected' : 'admin.collect.remove')}
          </Button>
        </SidePanelFooter>
      </div>
    ) : undefined;

  return (
    <SidePanel title={t('admin.collect.title')} onClose={onClose} footer={footer}>
      <div className="flex flex-col gap-5 text-sm">
        {firstStudentId ? null : (
          <StudentSearchField
            id="collect-student"
            label={t('admin.pickups.col.child')}
            students={students}
            value={studentId}
            onChange={choose}
          />
        )}
        {error ? (
          <ErrorState
            message={t(`admin.collect.error.${error}`)}
            onRetry={error === 'load' && studentId ? () => choose(studentId) : undefined}
          />
        ) : null}
        {view ? (
          <>
            <div>
              <p className="text-base font-semibold text-text">{view.student_name}</p>
              <p className="text-muted-foreground">
                {view.class_label} · {view.admission_no}
              </p>
            </div>
            {view.today.collected ? (
              <p className="rounded-md bg-success-muted px-4 py-3 text-success" role="status">
                {t('admin.collect.done', { time: view.today.collected.at ?? '', name: view.today.collected.by || '—' })}
              </p>
            ) : null}
            {view.blocked.length > 0 ? (
              <section
                className="flex flex-col gap-2 rounded-md border border-error/40 bg-error-muted px-4 py-3"
                aria-labelledby="collect-blocked"
              >
                <h3 id="collect-blocked" className="font-semibold text-error">
                  {t('admin.collect.blocked')}
                </h3>
                {view.blocked.map((row) => (
                  <div key={row.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0 text-text">
                      <p className="font-medium">{row.name}</p>
                      {row.note ? <p className="break-words">{row.note}</p> : null}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label={t('admin.collect.removeFor', { name: row.name })}
                      onClick={() => setAsking({ action: 'removeNote', id: row.id, name: row.name })}
                    >
                      {t('admin.collect.remove')}
                    </Button>
                  </div>
                ))}
              </section>
            ) : null}
            <section className="flex flex-col gap-3">
              <h3 className="font-semibold text-text">{t('admin.collect.guardians')}</h3>
              {view.guardians.map((row) => (
                <div key={row.id} className="rounded-md border border-border p-3">
                  {person({ kind: 'guardian', id: row.id }, row, t('admin.collect.guardianDetail'))}
                </div>
              ))}
            </section>
            <section className="flex flex-col gap-3">
              <h3 className="font-semibold text-text">{t('admin.collect.people')}</h3>
              {view.people.length === 0 ? <p className="text-muted-foreground">{t('admin.collect.noPeople')}</p> : null}
              {view.people.map((row) => (
                <div key={row.id} className="flex flex-wrap items-start gap-3 rounded-md border border-border p-3">
                  <PersonPhoto photo={row.photo} name={row.name} />
                  {person({ kind: 'person', id: row.id }, row, row.relation)}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    aria-label={t('admin.collect.removeFor', { name: row.name })}
                    onClick={() => setAsking({ action: 'removePerson', id: row.id, name: row.name })}
                  >
                    {t('admin.collect.remove')}
                  </Button>
                </div>
              ))}
              <p className="text-muted-foreground">{t('admin.collect.check')}</p>
            </section>
            <BlockedForm key={studentId} busy={busy} onSave={(input) => run(pickupsApi.addBlocked(studentId, input))} />
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}

function BlockedForm({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave: (input: { name: string; note: string }) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState(false);

  async function save() {
    if (!name.trim()) return setMissing(true);
    if (!(await onSave({ name: name.trim(), note: note.trim() }))) return;
    setOpen(false);
    setName('');
    setNote('');
  }

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {t('admin.collect.addBlocked')}
      </Button>
    );
  }
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border p-3">
      <h3 className="font-semibold text-text">{t('admin.collect.addBlocked')}</h3>
      <Input
        id="blocked-name"
        label={t('admin.collect.blockedPerson')}
        value={name}
        required
        maxLength={80}
        error={missing ? t('form.validation.required') : null}
        onChange={(e) => (setName(e.target.value), setMissing(false))}
      />
      <Input
        id="blocked-note"
        label={t('admin.collect.blockedNote')}
        hint={t('admin.collect.blockedHint')}
        value={note}
        maxLength={300}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </Button>
        <Button size="sm" disabled={busy} onClick={() => void save()}>
          {t('roster.save')}
        </Button>
      </div>
    </section>
  );
}
