import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../components/ErrorState';
import { SidePanel } from '../components/SidePanel';
import { privacyApi, type ConsentLogEntry, type ConsentRow } from '../lib/privacy-api';

/** F28 — every consent decision for one child: who, when, and on which notice. */
export function ConsentLogPanel({ row, onClose }: { row: ConsentRow; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [entries, setEntries] = useState<ConsentLogEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await privacyApi.log(row.student_id).catch(() => null);
    if (res?.ok) setEntries(res.body.data);
    else setFailed(true);
  }, [row.student_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <SidePanel title={t('admin.privacy.log.title', { name: row.name })} onClose={onClose}>
      {failed ? <ErrorState message={t('admin.privacy.log.error')} onRetry={() => void load()} /> : null}
      {!failed && entries === null ? (
        <p className="text-sm text-muted-foreground">{t('admin.privacy.log.loading')}</p>
      ) : null}
      {entries?.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('admin.privacy.log.empty')}</p>
      ) : null}
      <ul className="divide-y divide-border">
        {entries?.map((entry) => (
          <li
            key={`${entry.purpose}-${entry.accepted_at ?? entry.revoked_at}`}
            className="flex flex-col gap-1 py-4 text-sm"
          >
            <p className="font-medium text-text">{t(`admin.privacy.col.${entry.purpose}`)}</p>
            {entry.accepted_at ? (
              <p className="text-text">{t('admin.privacy.log.accepted', { date: when(entry.accepted_at) })}</p>
            ) : null}
            {entry.revoked_at ? (
              <p className="text-text">
                {t(
                  entry.accepted_at
                    ? `admin.privacy.log.ended.${entry.ended_by ?? 'unknown'}`
                    : 'admin.privacy.log.refused',
                  { date: when(entry.revoked_at) },
                )}
              </p>
            ) : null}
            <p className="text-muted-foreground">
              {[
                entry.guardian,
                t('admin.privacy.log.version', { version: entry.notice_version }),
                entry.language ? t(`locale.${entry.language}`) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </li>
        ))}
      </ul>
    </SidePanel>
  );
}
