import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed, callConsented } from '../../api/http';
import { getPickupPeopleMobile, removePickupPersonMobile, type PickupPeople, type PickupPerson } from '../../api/pickups';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AttendanceTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { PersonPhoto } from './PersonPhoto';

type Props = { studentId: string; onBack: () => void; onAdd: () => void };

/** F53 — the people who may collect the child for the family. */
export function PickupPeopleScreen({ studentId, onBack, onAdd }: Props) {
  const { t } = useTranslation();
  const child = useSelectedChild();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const queryKey = parentKeys.pickupPeople(studentId);
  const query = useRefreshableQuery({
    queryKey,
    queryFn: () => callConsented<PickupPeople>(getPickupPeopleMobile),
  });
  const view = query.data && !query.data.frozen ? query.data.data : null;
  const people = view?.data ?? [];

  async function remove(person: PickupPerson) {
    setBusyId(person.id);
    setFailed(false);
    try {
      await callAuthed((token) => removePickupPersonMobile(token, person.id));
    } catch {
      setFailed(true);
    }
    await queryClient.invalidateQueries({ queryKey });
    setBusyId(null);
  }

  const confirmRemove = (person: PickupPerson) =>
    Alert.alert(t('parent.pickupPeople.remove.title', { name: person.name }), t('parent.pickupPeople.remove.body'), [
      { text: t('parent.pickup.cancel.keep'), style: 'cancel' },
      { text: t('parent.pickupPeople.remove'), style: 'destructive', onPress: () => void remove(person) },
    ]);

  return (
    <Screen tabBar={false} refreshing={query.refreshing} onRefresh={query.refresh}>
      <ScreenHeader title={t('parent.pickupPeople.title')} subtitle={child.display_name} onBack={onBack} />
      {failed ? <Notice message={t('parent.pickup.error.save')} /> : null}
      <AsyncState
        loading={query.loading}
        error={query.error}
        errorMessage={t('parent.pickupPeople.error.load')}
        onRetry={query.refresh}
        frozen={query.data?.frozen}
        frozenMessage={t('parent.privacy.frozen')}
      >
        {view?.allowed ? (
          <>
            <Notice tone="info" message={t('parent.pickupPeople.how')} />
            <AsyncState
              loading={false}
              error={false}
              errorMessage=""
              empty={people.length === 0}
              emptyTitle={t('parent.pickupPeople.empty')}
              emptyIcon={AttendanceTabIcon}
            >
              <ListGroup inset={false}>
                {people.map((person) => (
                  <ListRow
                    key={person.id}
                    leading={<PersonPhoto studentId={studentId} photo={person.photo} name={person.name} />}
                    title={person.name}
                    subtitle={person.relation}
                    meta={person.phone}
                  >
                    {person.allowed ? null : <Notice tone="warning" message={t('parent.pickupPeople.notNow')} />}
                    <GlassButton
                      size="sm"
                      variant="danger"
                      loading={busyId === person.id}
                      onPress={() => confirmRemove(person)}
                      accessibilityLabel={`${t('parent.pickupPeople.remove')}, ${person.name}`}
                    >
                      {t('parent.pickupPeople.remove')}
                    </GlassButton>
                  </ListRow>
                ))}
              </ListGroup>
            </AsyncState>
            {people.length < view.max ? (
              <GlassButton onPress={onAdd}>{t('parent.pickupPeople.add')}</GlassButton>
            ) : (
              <Notice tone="info" message={t('parent.pickupPeople.full', { count: view.max })} />
            )}
          </>
        ) : (
          <Notice tone="warning" message={t('parent.pickup.notAllowed')} />
        )}
      </AsyncState>
    </Screen>
  );
}
