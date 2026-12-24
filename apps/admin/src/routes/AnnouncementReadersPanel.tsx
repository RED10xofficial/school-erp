import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { SidePanel } from '../components/SidePanel';
import {
  announcementsApi,
  type AdminAnnouncementSummary,
  type AnnouncementReader,
  type AnnouncementReaders,
} from '../lib/announcements-api';
import { formatAnnouncementWhen } from '../lib/announcements-display';

type Show = 'unopened' | 'unconfirmed' | 'all';

const PAGE = 50;

/** F38 — how many opened it, and who has not. */
export function AnnouncementReadersPanel({ row, onClose }: { row: AdminAnnouncementSummary; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [report, setReport] = useState<AnnouncementReaders | null>(null);
  const [failed, setFailed] = useState(false);
  const [show, setShow] = useState<Show>(row.needs_ack ? 'unconfirmed' : 'unopened');
  const [limit, setLimit] = useState(PAGE);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await announcementsApi.readers(row.id).catch(() => null);
    if (res?.ok) setReport(res.body);
    else setFailed(true);
  }, [row.id]);

  useEffect(() => void load(), [load]);

  const rows = report?.rows ?? [];
  const reachable = rows.filter((r) => !r.unreachable);
  const opened = reachable.filter((r) => r.read_at).length;
  const confirmed = reachable.filter((r) => r.acknowledged_at).length;
  const shown = rows.filter((r) =>
    show === 'all' ? true : show === 'unconfirmed' ? !r.acknowledged_at : !r.read_at,
  );
  const kind = report?.kind ?? 'families';
  const when = (iso: string) => formatAnnouncementWhen(iso, i18n.language);

  function detail(r: AnnouncementReader): string {
    if (r.unreachable) return t('admin.announce.readers.unreachable');
    if (r.acknowledged_at) {
      return r.acknowledged_by
        ? t('admin.announce.readers.confirmedBy', { name: r.acknowledged_by, when: when(r.acknowledged_at) })
        : t('admin.announce.readers.confirmedAt', { when: when(r.acknowledged_at) });
    }
    if (r.read_at) {
      return r.read_by
        ? t('admin.announce.readers.openedBy', { name: r.read_by, when: when(r.read_at) })
        : t('admin.announce.readers.openedAt', { when: when(r.read_at) });
    }
    return r.guardian ? t('admin.announce.readers.guardian', { name: r.guardian }) : '';
  }

  const badge = (r: AnnouncementReader) =>
    r.unreachable
      ? (['blocked', 'noAccess'] as const)
      : r.acknowledged_at
        ? (['success', 'confirmed'] as const)
        : r.read_at
          ? ([report?.needs_ack ? 'warning' : 'success', 'opened'] as const)
          : (['muted', 'notOpened'] as const);

  return (
    <SidePanel title={t('admin.announce.readers.title')} onClose={onClose}>
      <div className="flex flex-col gap-5">
        <p className="font-medium text-text">{row.title}</p>
        {failed ? (
          <ErrorState message={t('admin.announce.readers.error')} onRetry={() => void load()} />
        ) : !report ? (
          <p className="text-sm text-muted-foreground">{t('roster.loading')}</p>
        ) : !report.tracked ? (
          <p className="text-sm text-muted-foreground">{t('admin.announce.readers.expired')}</p>
        ) : (
          <>
            <dl className="flex flex-wrap gap-x-10 gap-y-4" role="status">
              <Count label={t('admin.announce.readers.opened')} value={opened} total={reachable.length} />
              {report.needs_ack ? (
                <Count label={t('admin.announce.readers.confirmed')} value={confirmed} total={reachable.length} />
              ) : null}
            </dl>
            <p className="text-sm text-muted-foreground">{t(`admin.announce.readers.hint.${kind}`)}</p>
            <FieldSelect
              label={t('admin.announce.readers.show')}
              required={false}
              value={show === 'all' ? '' : show}
              placeholder={t('admin.announce.readers.show.all')}
              onChange={(value) => {
                setShow((value || 'all') as Show);
                setLimit(PAGE);
              }}
              options={(report.needs_ack ? (['unconfirmed', 'unopened'] as const) : (['unopened'] as const)).map(
                (value) => ({ value, label: t(`admin.announce.readers.show.${value}`) }),
              )}
            />
            {shown.length === 0 ? (
              <p className="text-sm text-text">{t(rows.length === 0 ? 'admin.announce.readers.nobody' : 'admin.announce.readers.done')}</p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {shown.slice(0, limit).map((r) => {
                  const [tone, state] = badge(r);
                  return (
                    <li key={r.id} className="flex items-start justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-text">
                          {r.name}
                          {r.class_label ? <span className="font-normal text-muted-foreground">, {r.class_label}</span> : null}
                        </p>
                        <p className="text-sm text-muted-foreground">{detail(r)}</p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap">
                        <Badge tone={tone}>{t(`admin.announce.readers.state.${state}`)}</Badge>
                      </span>
                    </li>
                  );
                })}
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

function Count({ label, value, total }: { label: string; value: number; total: number }) {
  const { t } = useTranslation();
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums text-text">
        {t('admin.announce.readers.ofTotal', { count: value, total })}
      </dd>
    </div>
  );
}
