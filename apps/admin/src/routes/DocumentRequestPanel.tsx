import { useCallback, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import {
  documentError,
  documentName,
  documentsApi,
  STATUS_TONE,
  type DocumentChild,
  type DocumentRequestDetail,
  type DocumentStatus,
} from '../lib/documents-api';
import { DocumentCheck } from './DocumentCheck';
import { formatStudentDate } from './student-detail-parts';

const PAGE = 50;
const FILTERS = ['sent', 'missing', 'returned', 'accepted', 'all'] as const;
type Filter = DocumentStatus | 'all';

/** F57 — the children of one request; a click opens what a child sent. */
export function DocumentRequestPanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { t } = useTranslation();
  const [request, setRequest] = useState<DocumentRequestDetail | null>(null);
  const [filter, setFilter] = useState<Filter | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [child, setChild] = useState<DocumentChild | null>(null);
  const [asking, setAsking] = useState<'remind' | 'close' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await documentsApi.detail(id);
    if (!res.ok) return setError('admin.documents.error.load');
    setRequest(res.body);
    // What has to be checked comes first; once all is checked, every child is shown.
    const toCheck = res.body.children.some((c) => c.status === 'sent');
    setFilter((now) => (now && now !== 'sent' ? now : toCheck ? 'sent' : 'all'));
  }, [id]);
  useEffect(() => void load(), [load]);

  async function run() {
    if (!asking) return;
    setBusy(true);
    setError(null);
    const res = await (asking === 'remind' ? documentsApi.remind(id) : documentsApi.close(id));
    if (!res.ok) setError(documentError(res.body.error?.code));
    else setSaid(asking === 'remind' ? 'admin.documents.reminded' : null);
    setAsking(null);
    await load();
    onChanged();
    setBusy(false);
  }

  if (request && child) {
    return (
      <SidePanel title={documentName(request, t)} onClose={onClose}>
        <DocumentCheck
          requestId={id}
          child={child}
          onBack={() => setChild(null)}
          onChanged={() => {
            void load();
            onChanged();
          }}
        />
      </SidePanel>
    );
  }

  const children = request?.children ?? [];
  const waiting = children.filter((c) => c.status === 'missing' || c.status === 'returned').length;
  const rows = children.filter((c) => filter === 'all' || c.status === filter);
  const footer =
    request && !request.closed_at ? (
      asking ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-text" role="alert">
            {t(`admin.documents.confirm.${asking}`, { total: waiting })}
          </p>
          <SidePanelFooter>
            <Button variant="ghost" onClick={() => setAsking(null)}>
              {t('common.cancel')}
            </Button>
            <Button disabled={busy} onClick={() => void run()}>
              {t(`admin.documents.${asking}`)}
            </Button>
          </SidePanelFooter>
        </div>
      ) : (
        <SidePanelFooter>
          <Button variant="ghost" onClick={() => setAsking('close')}>
            {t('admin.documents.close')}
          </Button>
          <Button variant="secondary" disabled={waiting === 0} onClick={() => setAsking('remind')}>
            {t('admin.documents.remind')}
          </Button>
        </SidePanelFooter>
      )
    ) : undefined;

  return (
    <SidePanel title={request ? documentName(request, t) : t('admin.documents.title')} onClose={onClose} footer={footer}>
      <div className="flex flex-col gap-4 text-sm">
        {error ? <ErrorState message={t(error)} /> : null}
        {said ? (
          <p className="text-success" role="status">
            {t(said)}
          </p>
        ) : null}
        {request ? (
          <>
            <div className="flex flex-col gap-1 text-muted-foreground">
              <span>
                {request.audience === 'all' ? t('admin.documents.audience.all') : request.audience_label}
                {request.due_on ? ` · ${t('admin.documents.by', { date: formatStudentDate(request.due_on) })}` : ''}
              </span>
              <span>{t(`admin.documents.keep.${request.keep_months ?? 'leave'}`)}</span>
              {request.note ? <span className="text-text">{request.note}</span> : null}
            </div>
            <FieldSelect
              label={t('admin.documents.show')}
              value={filter ?? 'all'}
              onChange={(value) => {
                setFilter(value as Filter);
                setLimit(PAGE);
              }}
            >
              {FILTERS.map((value) => (
                <FieldSelectItem key={value} value={value}>
                  {t(`admin.documents.filter.${value}`)}
                </FieldSelectItem>
              ))}
            </FieldSelect>
            {rows.length === 0 ? <p className="text-muted-foreground">{t('admin.documents.filter.empty')}</p> : null}
            <ul className="divide-y divide-border">
              {rows.slice(0, limit).map((row) => (
                <li key={row.student_id}>
                  <button
                    type="button"
                    className="flex min-h-touch w-full items-center gap-3 py-2 text-left hover:bg-surface-sunken"
                    onClick={() => {
                      setSaid(null);
                      setChild(row);
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-text">{row.name}</span>
                      <span className="block text-muted-foreground">
                        {row.class_label} · {row.admission_no}
                      </span>
                    </span>
                    <Badge tone={STATUS_TONE[row.status]}>{t(`admin.documents.status.${row.status}`)}</Badge>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            {rows.length > limit ? (
              <Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>
                {t('admin.certificates.more')}
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}
