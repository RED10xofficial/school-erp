import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed, callConsented } from '../../api/http';
import { cancelPickupMobile, getChildPickupsMobile, type ChildPickup, type ChildPickups } from '../../api/pickups';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import type { Tone } from '../../theme/tones';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AttendanceTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';

const STATUS_TONE: Record<ChildPickup['status'], Tone> = {
  pending: 'warning',
  approved: 'success',
  declined: 'danger',
  cancelled: 'neutral',
  collected: 'success',
};

type Props = { studentId: string; onBack: () => void; onAsk: (view: ChildPickups) => void; onOpenPeople: () => void };

/** F36 — the child's early pickup requests, and the way to ask for one. */
export function ParentPickupScreen({ studentId, onBack, onAsk, onOpenPeople }: Props) {
  const { t, i18n } = useTranslation();
  const child = useSelectedChild();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const queryKey = parentKeys.pickups(studentId);
  const query = useRefreshableQuery({
    queryKey,
    queryFn: () => callConsented<ChildPickups>(getChildPickupsMobile),
  });
  const view = query.data && !query.data.frozen ? query.data.data : null;
  const rows = view?.data ?? [];

  async function cancel(row: ChildPickup) {
    setBusyId(row.id);
    setError(null);
    try {
      await callAuthed((token) => cancelPickupMobile(token, row.id));
    } catch (e) {
      setError(t(e instanceof ApiError && e.code === 'CLOSED' ? 'parent.pickup.error.CLOSED' : 'parent.pickup.error.save'));
    }
    await queryClient.invalidateQueries({ queryKey });
    setBusyId(null);
  }

  function confirmCancel(row: ChildPickup) {
    Alert.alert(t('parent.pickup.cancel.title'), when(row), [
      { text: t('parent.pickup.cancel.keep'), style: 'cancel' },
      { text: t('parent.pickup.cancel'), style: 'destructive', onPress: () => void cancel(row) },
    ]);
  }

  const when = (row: ChildPickup) => `${formatDateLabel(row.date, i18n.language)}, ${row.time}`;

  function status(row: ChildPickup): { label: string; tone: Tone } {
    if (row.over && row.status === 'pending') return { label: t('parent.pickup.status.unanswered'), tone: 'neutral' };
    if (row.over && row.status === 'approved') return { label: t('parent.pickup.status.notCollected'), tone: 'neutral' };
    return { label: t(`parent.pickup.status.${row.status}`), tone: STATUS_TONE[row.status] };
  }

  return (
    <Screen tabBar={false} refreshing={query.refreshing} onRefresh={query.refresh}>
      <ScreenHeader title={t('parent.pickup.title')} subtitle={child.display_name} onBack={onBack} />
      {error ? <Notice message={error} /> : null}
      <AsyncState
        loading={query.loading}
        error={query.error}
        errorMessage={t('parent.pickup.error.load')}
        onRetry={query.refresh}
        frozen={query.data?.frozen}
        frozenMessage={t('parent.privacy.frozen')}
      >
        {view?.allowed ? (
          <>
            <Notice tone="info" message={t('parent.pickup.how')} />
            <GlassButton onPress={() => onAsk(view)}>{t('parent.pickup.ask')}</GlassButton>
            <GlassButton variant="secondary" onPress={onOpenPeople}>
              {t('parent.pickupPeople.title')}
            </GlassButton>
          </>
        ) : (
          <Notice tone="warning" message={t('parent.pickup.notAllowed')} />
        )}
        <AsyncState
          loading={false}
          error={false}
          errorMessage=""
          empty={rows.length === 0}
          emptyTitle={t('parent.pickup.empty')}
          emptyIcon={AttendanceTabIcon}
        >
          <ListGroup inset={false}>
            {rows.map((row) => (
              <ListRow
                key={row.id}
                title={when(row)}
                subtitle={row.walk_in ? t('parent.pickup.walkIn') : row.mine ? row.reason : t('parent.pickup.otherGuardian')}
                meta={
                  [
                    !row.collected_at && row.person_name ? t('parent.pickup.sends', { name: row.person_name }) : '',
                    row.collected_at && !row.walk_in ? t('parent.pickup.collectedAt', { time: row.collected_at }) : '',
                    row.collected_by ? t('parent.pickup.collectedBy', { name: row.collected_by }) : '',
                    row.note ? t('parent.pickup.note', { note: row.note }) : '',
                  ]
                    .filter(Boolean)
                    .join('\n') || undefined
                }
                trailing={<StatusPill {...status(row)} />}
              >
                {row.can_cancel ? (
                  <GlassButton
                    size="sm"
                    variant="danger"
                    loading={busyId === row.id}
                    onPress={() => confirmCancel(row)}
                    accessibilityLabel={`${t('parent.pickup.cancel')}, ${when(row)}`}
                  >
                    {t('parent.pickup.cancel')}
                  </GlassButton>
                ) : null}
              </ListRow>
            ))}
          </ListGroup>
        </AsyncState>
      </AsyncState>
    </Screen>
  );
}
