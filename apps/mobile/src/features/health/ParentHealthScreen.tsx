import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { stopMedicineMobile, type ChildHealth, type ChildMedicine } from '../../api/child-health';
import { ApiError, callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { formatDateLabel } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import type { Tone } from '../../theme/tones';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';
import { OUTCOME_TONE, useChildHealth } from './useChildHealth';

const STATE_TONE: Record<ChildMedicine['state'], Tone> = {
  later: 'info',
  now: 'success',
  stopped: 'neutral',
  over: 'neutral',
};

/** Doses shown under a medicine; the newest say enough. */
const RECENT_DOSES = 3;

type Props = {
  studentId: string;
  onEditDetails: (view: ChildHealth) => void;
  onAddMedicine: (view: ChildHealth) => void;
};

/** F39 — emergency contacts, health details, medicines at school and sick-room visits. */
export function ParentHealthScreen({ studentId, onEditDetails, onAddMedicine }: Props) {
  const { t, i18n } = useTranslation();
  const child = useSelectedChild();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = useChildHealth(studentId);
  const view = query.data && !query.data.frozen ? query.data.data : null;
  const day = (iso: string) => formatDateLabel(iso, i18n.language);

  async function stop(medicine: ChildMedicine) {
    setBusyId(medicine.id);
    setError(null);
    try {
      await callAuthed((token) => stopMedicineMobile(token, medicine.id));
    } catch (e) {
      setError(t(e instanceof ApiError && e.code === 'CLOSED' ? 'parent.health.error.CLOSED' : 'parent.health.error.save'));
    }
    await queryClient.invalidateQueries({ queryKey: parentKeys.health(studentId) });
    setBusyId(null);
  }

  function confirmStop(medicine: ChildMedicine) {
    Alert.alert(t('parent.health.stop.title'), t('parent.health.stop.body', { name: medicine.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('parent.health.stop'), style: 'destructive', onPress: () => void stop(medicine) },
    ]);
  }

  function medicineMeta(m: ChildMedicine) {
    const doses = m.doses
      .slice(0, RECENT_DOSES)
      .map((d) => [t('parent.health.given', { date: day(d.date), time: d.time }), d.note].filter(Boolean).join('. '));
    const days = m.start === m.end ? day(m.start) : `${day(m.start)} – ${day(m.end)}`;
    return [days, m.note, ...doses].filter(Boolean).join('\n');
  }

  const profile = view?.profile;
  const details = profile
    ? (['allergies', 'conditions', 'instructions'] as const).filter((field) => profile[field])
    : [];

  return (
    <Screen refreshing={query.refreshing} onRefresh={query.refresh}>
      <ScreenHeader title={t('parent.health.title')} subtitle={child.display_name} />
      {error ? <Notice message={error} /> : null}
      <AsyncState
        loading={query.loading}
        error={query.error}
        errorMessage={t('parent.health.error.load')}
        onRetry={query.refresh}
        frozen={query.data?.frozen}
        frozenMessage={t('parent.privacy.frozen')}
      >
        {view && profile ? (
          <>
            <Notice tone="info" message={t('parent.health.whoSees')} />
            <Section
              title={t('health.contacts')}
              action={{ label: t('parent.health.edit'), onPress: () => onEditDetails(view) }}
            >
              <ListGroup inset={false}>
                {profile.contacts.length === 0 ? (
                  <ListRow title={t('parent.health.contacts.none')} subtitle={t('parent.health.contacts.noneHint')} />
                ) : (
                  profile.contacts.map((c, index) => (
                    <ListRow key={index} title={`${index + 1}. ${c.name}`} subtitle={c.relation} meta={c.phone} />
                  ))
                )}
              </ListGroup>
            </Section>
            <Section title={t('parent.health.details')}>
              <ListGroup inset={false}>
                {details.length === 0 ? (
                  <ListRow title={t('parent.health.details.none')} subtitle={t('parent.health.details.noneHint')} />
                ) : (
                  details.map((field) => <ListRow key={field} title={t(`health.${field}`)} subtitle={profile[field]} />)
                )}
              </ListGroup>
              <GlassButton variant="secondary" onPress={() => onEditDetails(view)}>
                {t('parent.health.editDetails')}
              </GlassButton>
            </Section>
            <Section title={t('parent.health.medicines')}>
              {view.medicines.length > 0 ? (
                <ListGroup inset={false}>
                  {view.medicines.map((m) => (
                    <ListRow
                      key={m.id}
                      title={m.name}
                      subtitle={`${m.dose}, ${m.when}`}
                      meta={medicineMeta(m)}
                      trailing={<StatusPill tone={STATE_TONE[m.state]} label={t(`parent.health.state.${m.state}`)} />}
                    >
                      {m.can_stop ? (
                        <GlassButton
                          size="sm"
                          variant="danger"
                          loading={busyId === m.id}
                          onPress={() => confirmStop(m)}
                          accessibilityLabel={`${t('parent.health.stop')}, ${m.name}`}
                        >
                          {t('parent.health.stop')}
                        </GlassButton>
                      ) : null}
                    </ListRow>
                  ))}
                </ListGroup>
              ) : null}
              <GlassButton variant="secondary" onPress={() => onAddMedicine(view)}>
                {t('parent.health.addMedicine')}
              </GlassButton>
            </Section>
            <Section title={t('parent.health.visits')}>
              <ListGroup inset={false}>
                {view.visits.length === 0 ? (
                  <ListRow title={t('parent.health.visits.none')} />
                ) : (
                  view.visits.map((v) => (
                    <ListRow
                      key={v.id}
                      title={v.problem}
                      subtitle={v.action}
                      meta={`${day(v.date)}, ${v.time}`}
                      trailing={<StatusPill tone={OUTCOME_TONE[v.outcome]} label={t(`health.outcome.${v.outcome}`)} />}
                    />
                  ))
                )}
              </ListGroup>
            </Section>
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}
