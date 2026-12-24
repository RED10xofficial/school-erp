import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { ErrorState } from '../components/ErrorState';
import { childHealthApi, type ChildHealth } from '../lib/child-health-api';
import { meetingDate } from '../lib/meetings-api';
import { EmergencyContacts } from './EmergencyContacts';
import { OUTCOME_TONE } from './SickRoomTab';
import { DetailRow, DetailSection } from './student-detail-parts';

const RECENT = 5;

/** F39 — emergency details, medicines and sick-room visits on the student page. */
export function StudentHealthSection({ studentId }: { studentId: string }) {
  const { t, i18n } = useTranslation();
  const [health, setHealth] = useState<ChildHealth | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const res = await childHealthApi.child(studentId);
    if (res.ok) setHealth(res.body);
    setFailed(!res.ok);
  }, [studentId]);

  useEffect(() => void load(), [load]);

  if (failed) return <ErrorState message={t('admin.health.error.load')} onRetry={() => void load()} />;
  if (!health) return null;
  const { profile, medicines, visits } = health;
  const none = <span className="text-muted-foreground">{t('admin.studentDetail.none')}</span>;
  const day = (date: string) => meetingDate(date, i18n.language);

  return (
    <DetailSection title={t('admin.health.section')}>
      <DetailRow label={t('health.contacts')} value={<EmergencyContacts contacts={profile.contacts} />} />
      <DetailRow
        label={t('health.allergies')}
        value={profile.allergies ? <span className="font-medium text-error">{profile.allergies}</span> : none}
      />
      <DetailRow label={t('health.conditions')} value={profile.conditions || none} />
      <DetailRow label={t('health.instructions')} value={profile.instructions || none} />
      <DetailRow
        label={t('admin.health.tab.medicines.all')}
        value={
          medicines.length === 0 ? (
            none
          ) : (
            <ul className="flex flex-col gap-3">
              {medicines.slice(0, RECENT).map((m) => (
                <li key={m.id}>
                  <span className="font-medium">{m.name}</span>: {m.dose}, {m.when}{' '}
                  <Badge tone={m.state === 'now' ? 'success' : 'muted'}>{t(`admin.health.state.${m.state}`)}</Badge>
                  <span className="block text-muted-foreground">
                    {day(m.start)} – {day(m.end)}, {m.guardian_name}
                  </span>
                  {m.doses[0] ? (
                    <span className="block text-muted-foreground">
                      {t('admin.health.lastGiven', { date: day(m.doses[0].date), time: m.doses[0].time })}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )
        }
      />
      <DetailRow
        label={t('admin.health.tab.visits')}
        value={
          visits.length === 0 ? (
            none
          ) : (
            <ul className="flex flex-col gap-3">
              {visits.slice(0, RECENT).map((v) => (
                <li key={v.id}>
                  <span className="font-medium">{v.problem}</span>{' '}
                  <Badge tone={OUTCOME_TONE[v.outcome]}>{t(`health.outcome.${v.outcome}`)}</Badge>
                  <span className="block">{v.action}</span>
                  <span className="block text-muted-foreground">
                    {day(v.date)}, {v.time}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      />
    </DetailSection>
  );
}
