import { useEffect, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { joinApi, type JoinRow } from '../lib/join-api';
import { printHtml } from '../lib/print-html';
import { rosterApi } from '../lib/roster-api';

const newOnes = (rows: JoinRow[]) => rows.filter((row) => !row.staff && row.state === 'new').map((row) => row.contact_id);

/** F50 — prints a slip with a QR code for each guardian of a class. */
export function JoinSlipsPanel({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [divisions, setDivisions] = useState<{ value: string; label: string }[]>([]);
  const [division, setDivision] = useState('');
  const [rows, setRows] = useState<JoinRow[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'load' | 'save' | 'changed' | null>(null);
  const [printed, setPrinted] = useState(false);
  // A slow answer for a class chosen earlier must not replace the newer one.
  const wanted = useRef('');

  useEffect(() => {
    rosterApi
      .listClasses()
      .then((res) => {
        if (!res.ok) return setError('load');
        setDivisions(
          res.body.items.flatMap((k) => k.divisions.map((d) => ({ value: d.id, label: `${k.name} ${d.name}` }))),
        );
      })
      .catch(() => setError('load'));
  }, []);

  async function load(id: string, choose: (rows: JoinRow[]) => string[]) {
    wanted.current = id;
    const res = await joinApi.list(id);
    if (wanted.current !== id) return;
    if (!res.ok) return setError('load');
    setRows(res.body.rows);
    setChosen(choose(res.body.rows));
  }

  function pick(id: string) {
    setDivision(id);
    setRows(null);
    setChosen([]);
    setError(null);
    setPrinted(false);
    void load(id, newOnes);
  }

  async function print() {
    setBusy(true);
    setError(null);
    setPrinted(false);
    const res = await joinApi.make(division, chosen);
    if (res.ok) {
      printHtml(res.body.html);
      setPrinted(true);
      await load(division, () => []);
    } else {
      await load(division, (next) => chosen.filter((id) => next.some((row) => row.contact_id === id && !row.staff)));
      setError(res.status === 409 ? 'changed' : 'save');
    }
    setBusy(false);
  }

  const unused = newOnes(rows ?? []);
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

  return (
    <SidePanel
      title={t('admin.join.title')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button type="button" disabled={busy || chosen.length === 0} onClick={() => void print()}>
            <Printer className="mr-2 size-4" aria-hidden />
            {t('admin.join.print', { count: chosen.length })}
          </Button>
        </SidePanelFooter>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-text">{t('admin.join.hint')}</p>
        <p className="text-muted-foreground">{t('admin.join.check')}</p>
        <FieldSelect
          label={t('admin.join.class')}
          placeholder={t('admin.join.classPlaceholder')}
          value={division}
          onChange={pick}
          options={divisions}
          disabled={busy}
        />
        {error ? (
          <ErrorState
            message={t(`admin.join.error.${error}`)}
            onRetry={error === 'load' && division ? () => pick(division) : undefined}
          />
        ) : null}
        {printed ? (
          <p role="status" className="rounded-lg bg-secondary p-3 text-secondary-foreground">
            {t('admin.join.printed')}
          </p>
        ) : null}
        {division && !rows && error !== 'load' ? <Skeleton className="h-40 w-full" /> : null}
        {rows?.length === 0 ? <p className="text-muted-foreground">{t('admin.join.empty')}</p> : null}
        {rows?.length ? (
          <fieldset className="flex flex-col gap-1" disabled={busy}>
            <legend className="mb-2 font-medium text-text">{t('admin.join.who')}</legend>
            {unused.length > 0 ? (
              <label className="flex min-h-9 items-center gap-3 font-medium text-text">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={unused.every((id) => chosen.includes(id))}
                  onChange={(e) =>
                    setChosen((prev) => [...prev.filter((id) => !unused.includes(id)), ...(e.target.checked ? unused : [])])
                  }
                />
                {t('admin.join.allNew')}
              </label>
            ) : null}
            {rows.map((row) => (
              <label key={row.contact_id} className="flex items-start gap-3 border-t border-border py-2 text-text">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-primary"
                  checked={chosen.includes(row.contact_id)}
                  disabled={row.staff}
                  onChange={(e) =>
                    setChosen((prev) =>
                      e.target.checked ? [...prev, row.contact_id] : prev.filter((id) => id !== row.contact_id),
                    )
                  }
                />
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className="break-words font-medium">{row.name}</span>
                  <span className="break-words text-muted-foreground">{row.children.join(', ')}</span>
                  {row.staff ? (
                    <span className="text-muted-foreground">{t('admin.join.staff')}</span>
                  ) : (
                    <Badge tone={row.state === 'using' ? 'success' : 'muted'}>
                      {t(`admin.join.state.${row.state}`, { date: row.code_until ? day(row.code_until) : '' })}
                    </Badge>
                  )}
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}
        {rows?.some((row) => row.state === 'using' && chosen.includes(row.contact_id)) ? (
          <p className="text-warning">{t('admin.join.usingWarning')}</p>
        ) : null}
      </div>
    </SidePanel>
  );
}
