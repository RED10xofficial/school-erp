import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import { getClassPickupsMobile, type ClassPickup } from '../../api/pickups';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';

/** F36 — children of the class whom the office lets leave early today, and who comes for them. */
export function LeavingEarlyCard() {
  const { t } = useTranslation();
  const { data, error } = useRefreshableQuery({
    queryKey: teacherKeys.pickups(),
    queryFn: () => callAuthed<{ data: ClassPickup[] }>(getClassPickupsMobile),
    staleTime: 0,
  });
  if (error) return <Notice message={t('teacher.pickup.error')} />;
  if (!data?.data.length) return null;
  return (
    <Section title={t('teacher.pickup.title')}>
      <ListGroup inset={false}>
        {data.data.map((row) => (
          <ListRow
            key={row.id}
            title={row.student_name}
            subtitle={t('teacher.pickup.with', { name: row.guardian_name })}
            trailing={
              row.collected_at ? (
                <StatusPill tone="success" label={t('teacher.pickup.left', { time: row.collected_at })} />
              ) : (
                <StatusPill tone="info" label={row.time} />
              )
            }
          />
        ))}
      </ListGroup>
    </Section>
  );
}
