import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { withdrawLeaveMobile, type OwnLeave, type OwnLeaveList } from '../../api/staff-leave';
import { formatDateLabel } from '../../lib/dates';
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
import { useOwnLeave } from './useStaffLeave';

const STATUS_TONE: Record<OwnLeave['status'], Tone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

/** F40 — the teacher's own leave: days taken this school year, and every application. */
export function OwnLeaveScreen({ onApply }: { onApply: (view: OwnLeaveList) => void }) {
  const { t, i18n } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useOwnLeave();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const day = (iso: string) => formatDateLabel(iso, i18n.language);

  async function withdraw(leave: OwnLeave) {
    setBusyId(leave.id);
    setFailed(null);
    try {
      await callAuthed((token) => withdrawLeaveMobile(token, leave.id));
    } catch (e) {
      setFailed(t(e instanceof ApiError && e.code === 'CLOSED' ? 'teacher.ownLeave.error.CLOSED' : 'teacher.ownLeave.error.save'));
    }
    await queryClient.invalidateQueries({ queryKey: teacherKeys.ownLeave() });
    setBusyId(null);
  }

  function confirmWithdraw(leave: OwnLeave) {
    Alert.alert(t('teacher.ownLeave.withdraw'), t('teacher.ownLeave.withdrawAsk', { date: day(leave.start) }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('teacher.ownLeave.withdraw'), style: 'destructive', onPress: () => void withdraw(leave) },
    ]);
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('teacher.ownLeave.title')} />
      {failed ? <Notice message={failed} /> : null}
      <AsyncState loading={loading} error={error} errorMessage={t('teacher.ownLeave.error.load')} onRetry={refresh}>
        {data ? (
          <>
            <Section title={t('teacher.ownLeave.balance')}>
              <ListGroup inset={false}>
                {data.balances.map((b) => (
                  <ListRow
                    key={b.type}
                    title={t(`staffLeave.type.${b.type}`)}
                    subtitle={
                      b.allowed === null
                        ? t('teacher.ownLeave.taken', { taken: b.taken })
                        : t('teacher.ownLeave.takenOf', { taken: b.taken, allowed: b.allowed })
                    }
                    meta={b.waiting > 0 ? t('teacher.ownLeave.waiting', { count: b.waiting }) : undefined}
                  />
                ))}
              </ListGroup>
              <GlassButton onPress={() => onApply(data)}>{t('teacher.ownLeave.apply')}</GlassButton>
            </Section>
            <Section title={t('teacher.ownLeave.list')}>
              <ListGroup inset={false}>
                {data.data.length === 0 ? (
                  <ListRow title={t('teacher.ownLeave.none')} />
                ) : (
                  data.data.map((l) => (
                    <ListRow
                      key={l.id}
                      title={l.start === l.end ? day(l.start) : `${day(l.start)} – ${day(l.end)}`}
                      subtitle={`${t(`staffLeave.type.${l.type}`)}, ${t('teacher.ownLeave.days', { count: l.days })}`}
                      meta={[l.reason, l.note ? t('teacher.ownLeave.note', { note: l.note }) : ''].filter(Boolean).join('\n') || undefined}
                      trailing={<StatusPill tone={STATUS_TONE[l.status]} label={t(`staffLeave.status.${l.status}`)} />}
                    >
                      {l.can_withdraw ? (
                        <GlassButton
                          size="sm"
                          variant="danger"
                          loading={busyId === l.id}
                          onPress={() => confirmWithdraw(l)}
                          accessibilityLabel={`${t('teacher.ownLeave.withdraw')}, ${day(l.start)}`}
                        >
                          {t('teacher.ownLeave.withdraw')}
                        </GlassButton>
                      ) : null}
                    </ListRow>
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
