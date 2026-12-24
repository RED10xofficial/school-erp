import { useTranslation } from 'react-i18next';

import { Notice } from '../../ui/layout/Notice';
import { useChildHealth } from './useChildHealth';

/** F39 — on the home screen while the child has been to the sick room today. */
export function SickRoomNotice({ studentId }: { studentId: string }) {
  const { t } = useTranslation();
  const { data } = useChildHealth(studentId);
  const view = data && !data.frozen ? data.data : null;
  const visit = view?.visits.find((v) => v.date === view.today);
  if (!visit) return null;
  return (
    <Notice
      tone="warning"
      title={t('parent.health.visitToday', { time: visit.time })}
      message={`${visit.problem}\n${visit.action}\n${t(`health.outcome.${visit.outcome}`)}`}
    />
  );
}
