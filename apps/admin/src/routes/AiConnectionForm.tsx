import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { PageSurface } from '../components/PageLayout';
import { aiApi, type AiConnection, type AiConnectionKind } from '../lib/ai-api';

const BLANK = { kind: 'openai' as AiConnectionKind, base_url: '', model: '', data_location: '', api_key: '' };
const ADDRESS_HINT = { openai: 'https://api.example.com/v1', anthropic: 'https://api.anthropic.com' };
/** Server codes with their own message; anything else is a plain "could not save". */
const KNOWN = ['AI_URL_NOT_ALLOWED', 'AI_KEY_REQUIRED', 'AI_KEY_SECRET_MISSING', 'AI_PROVIDER_ERROR'];

/** F60 — the school's own AI service. DPDP: saving needs the agreement to be confirmed each time. */
export function AiConnectionForm() {
  const { t } = useTranslation();
  const [connection, setConnection] = useState<AiConnection | null>(null);
  const [draft, setDraft] = useState(BLANK);
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const show = useCallback((next: AiConnection | null) => {
    setConnection(next);
    setDraft(
      next
        ? { kind: next.kind, base_url: next.base_url, model: next.model, data_location: next.data_location, api_key: '' }
        : BLANK,
    );
    setAgreed(false);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await aiApi.connection().catch(() => null);
    setLoading(false);
    if (!res?.ok) setError(t('admin.aiConnection.error.load'));
    else show(res.body.connection);
  }, [show, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const failure = (code: string | undefined) =>
    t(`admin.aiConnection.error.${code && KNOWN.includes(code) ? code : 'save'}`);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setStatus('');
    try {
      await action();
    } catch {
      setError(t('admin.aiConnection.error.save'));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const { api_key, ...fields } = draft;
    if (!fields.base_url.trim() || !fields.model.trim() || fields.data_location.trim().length < 2) {
      setError(t('admin.aiConnection.error.missing'));
      return;
    }
    if (!agreed) {
      setError(t('admin.aiConnection.error.agreement'));
      return;
    }
    void run(async () => {
      const res = await aiApi.connect({ ...fields, ...(api_key.trim() ? { api_key: api_key.trim() } : {}), dpa_confirmed: true });
      if (!res.ok) setError(failure(res.body.error?.code));
      else {
        show(res.body.connection);
        setStatus(t('admin.aiConnection.saved'));
      }
    });
  }

  const test = () =>
    run(async () => {
      const res = await aiApi.testConnection();
      if (!res.ok) setError(failure(res.body.error?.code));
      else setStatus(t('admin.aiConnection.testOk'));
    });

  const disconnect = () => {
    if (!window.confirm(t('admin.aiConnection.confirmDisconnect'))) return;
    void run(async () => {
      const res = await aiApi.disconnect();
      if (!res.ok) setError(failure(res.body.error?.code));
      else show(null);
    });
  };

  const field = (key: 'base_url' | 'model' | 'data_location' | 'api_key', extra: Record<string, unknown> = {}) => (
    <Input
      id={`ai-${key}`}
      label={t(`admin.aiConnection.field.${key}`)}
      value={draft[key]}
      onChange={(event) => {
        setDraft((prev) => ({ ...prev, [key]: event.target.value }));
        setStatus('');
      }}
      {...extra}
    />
  );

  return (
    <PageSurface className="p-6">
      <form className="flex flex-col gap-4" noValidate onSubmit={save}>
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center gap-2 text-base font-medium text-text">
            {t('admin.aiConnection.title')}
            {loading ? null : (
              <Badge tone={connection ? 'success' : 'muted'}>
                {t(connection ? 'admin.aiConnection.connected' : 'admin.aiConnection.notConnected')}
              </Badge>
            )}
          </h2>
          <p className="text-sm text-muted-foreground">{t('admin.aiConnection.hint')}</p>
        </div>
        {error ? <ErrorState message={error} /> : null}
        <div className="grid gap-4 md:grid-cols-2">
          <FieldSelect
            label={t('admin.aiConnection.field.kind')}
            value={draft.kind}
            onChange={(kind) => setDraft((prev) => ({ ...prev, kind: kind as AiConnectionKind }))}
            options={(['openai', 'anthropic'] as const).map((value) => ({
              value,
              label: t(`admin.aiConnection.kind.${value}`),
            }))}
          />
          {field('base_url', { type: 'url', maxLength: 200, placeholder: ADDRESS_HINT[draft.kind], required: true })}
          {field('model', { maxLength: 100, required: true })}
          {field('api_key', {
            type: 'password',
            maxLength: 500,
            autoComplete: 'off',
            placeholder: connection?.has_key ? t('admin.aiConnection.keyStored') : '',
          })}
          {field('data_location', { maxLength: 100, required: true })}
        </div>
        <label className="flex items-start gap-3 text-sm text-text">
          <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>{t('admin.aiConnection.agreement')}</span>
        </label>
        <p className="text-sm text-muted-foreground">{t('admin.aiConnection.consentNote')}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || loading}>
            {t('roster.save')}
          </Button>
          {connection ? (
            <>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => void test()}>
                {t('admin.aiConnection.test')}
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={disconnect}>
                {t('admin.aiConnection.disconnect')}
              </Button>
            </>
          ) : null}
          <p role="status" className="text-sm text-muted-foreground">
            {status}
          </p>
        </div>
      </form>
    </PageSurface>
  );
}
