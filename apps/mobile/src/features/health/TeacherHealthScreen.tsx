import { Linking } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ClassHealthRow } from '../../api/child-health';
import { ListGroup } from '../../ui/layout/ListGroup';
import { HealthTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';
import { useClassHealth } from './useClassHealth';
import { OUTCOME_TONE } from './useChildHealth';

/** F39 — health details, medicines and sick-room visits of today for the teacher's own class. */
export function TeacherHealthScreen() {
  const { t } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useClassHealth();

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('teacher.health.title')} />
      <AsyncState loading={loading} error={error} errorMessage={t('teacher.health.error')} onRetry={refresh}>
        {data === null ? (
          <Notice tone="info" message={t('teacher.health.noClass')} />
        ) : (
          <AsyncState
            loading={false}
            error={false}
            errorMessage=""
            empty={data?.length === 0}
            emptyTitle={t('teacher.health.empty')}
            emptyIcon={HealthTabIcon}
          >
            <Notice tone="info" message={t('teacher.health.private')} />
            {data?.map((row) => <Child key={row.student_id} row={row} />)}
          </AsyncState>
        )}
      </AsyncState>
    </Screen>
  );
}

function Child({ row }: { row: ClassHealthRow }) {
  const { t } = useTranslation();
  return (
    <Section title={row.student_name}>
      {row.allergies ? <Notice title={t('health.allergies')} message={row.allergies} /> : null}
      <ListGroup inset={false}>
        {(['conditions', 'instructions'] as const)
          .filter((field) => row[field])
          .map((field) => (
            <ListRow key={field} title={t(`health.${field}`)} subtitle={row[field]} />
          ))}
        {row.visits.map((v) => (
          <ListRow
            key={v.id}
            title={t('teacher.health.visit', { time: v.time })}
            subtitle={`${v.problem}\n${v.action}`}
            trailing={<StatusPill tone={OUTCOME_TONE[v.outcome]} label={t(`health.outcome.${v.outcome}`)} />}
          />
        ))}
        {row.medicines.map((m) => (
          <ListRow
            key={m.id}
            title={t('teacher.health.medicine', { name: m.name })}
            subtitle={`${m.dose}, ${m.when}`}
            trailing={
              m.given_today.length > 0 ? (
                <StatusPill tone="success" label={t('teacher.health.given', { times: m.given_today.join(', ') })} />
              ) : (
                <StatusPill tone="neutral" label={t('teacher.health.notYet')} />
              )
            }
          />
        ))}
        {row.contacts.map((c, index) => (
          <ListRow
            key={index}
            title={`${index + 1}. ${c.name} (${c.relation})`}
            subtitle={c.phone}
            accessibilityLabel={t('teacher.health.call', { name: c.name })}
            onPress={() => void Linking.openURL(`tel:${c.phone.replace(/[^\d+]/g, '')}`).catch(() => {})}
          />
        ))}
      </ListGroup>
    </Section>
  );
}
