import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { DataTable, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { documentName, documentsApi, STATUS_TONE, type DocumentRequestRow } from '../lib/documents-api';
import { DocumentAskPanel } from './DocumentAskPanel';
import { DocumentRequestPanel } from './DocumentRequestPanel';
import { formatStudentDate } from './student-detail-parts';

const SHOWN = ['sent', 'returned', 'missing', 'accepted'] as const;

/** Everything the office asked for, with what still has to be checked. */
export function DocumentRequestsTab() {
  const { t } = useTranslation();
  const [state, setState] = useState<'open' | 'closed'>('open');
  const shown = useRef(state);
  const [rows, setRows] = useState<DocumentRequestRow[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [panel, setPanel] = useState<'ask' | { id: string } | null>(null);

  const load = useCallback(async (which: 'open' | 'closed', before?: string | null) => {
    const res = await documentsApi.list(which, before);
    if (shown.current !== which) return; // The other list was chosen meanwhile.
    setFailed(!res.ok);
    if (!res.ok) return;
    setRows((now) => (before ? [...(now ?? []), ...res.body.data] : res.body.data));
    setNext(res.body.next_before);
  }, []);
  useEffect(() => {
    shown.current = state;
    setRows(null);
    void load(state);
  }, [state, load]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FieldSelect
          className="sm:w-56"
          label={t('admin.documents.show')}
          value={state}
          onChange={(value) => setState(value as 'open' | 'closed')}
        >
          <FieldSelectItem value="open">{t('admin.documents.show.open')}</FieldSelectItem>
          <FieldSelectItem value="closed">{t('admin.documents.show.closed')}</FieldSelectItem>
        </FieldSelect>
        <Button onClick={() => setPanel('ask')}>{t('admin.documents.ask')}</Button>
      </div>
      {failed ? <ErrorState message={t('admin.documents.error.load')} onRetry={() => void load(state)} /> : null}
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.documents.col.document')}</TableHeadCell>
            <TableHeadCell>{t('admin.documents.col.who')}</TableHeadCell>
            <TableHeadCell>{t('admin.documents.col.due')}</TableHeadCell>
            <TableHeadCell>{t('admin.documents.col.progress')}</TableHeadCell>
            <TableHeadCell className="text-right">{t('roster.students.actions')}</TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {rows === null ? (
            failed ? null : <TableSkeletonRows columns={5} rows={3} />
          ) : rows.length === 0 ? (
            <TableEmptyRow colSpan={5} message={t(`admin.documents.empty.${state}`)} />
          ) : (
            rows.map((row) => (
              <tr key={row.id} className="align-top">
                <td className="min-w-36 px-4 py-3 font-medium text-text">{documentName(row, t)}</td>
                <td className="min-w-32 px-4 py-3 text-text">
                  {row.audience === 'all' ? t('admin.documents.audience.all') : row.audience_label}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-text">{row.due_on ? formatStudentDate(row.due_on) : '—'}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {SHOWN.filter((s) => row.counts[s] > 0).map((s) => (
                      <Badge key={s} tone={STATUS_TONE[s]}>
                        {t(`admin.documents.count.${s}`, { total: row.counts[s] })}
                      </Badge>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <Button
                    size="sm"
                    variant={row.counts.sent > 0 ? 'default' : 'secondary'}
                    aria-label={t('admin.pickups.actionFor', { action: t('admin.documents.open'), name: documentName(row, t) })}
                    onClick={() => setPanel({ id: row.id })}
                  >
                    {t('admin.documents.open')}
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
      {next ? (
        <Button variant="secondary" className="self-center" onClick={() => void load(state, next)}>
          {t('admin.certificates.more')}
        </Button>
      ) : null}
      {panel === 'ask' ? (
        <DocumentAskPanel
          onClose={() => setPanel(null)}
          onSaved={() => {
            setPanel(null);
            if (state === 'open') void load('open');
            else setState('open');
          }}
        />
      ) : panel ? (
        <DocumentRequestPanel id={panel.id} onClose={() => setPanel(null)} onChanged={() => void load(state)} />
      ) : null}
    </div>
  );
}
