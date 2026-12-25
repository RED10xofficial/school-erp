import { useState } from 'react';
import { Switch } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import {
  saveOfficeHoursMobile,
  savePushPreferencesMobile,
  type AlertPreferences,
  type Hours,
  type PushSettings,
} from '../../api/push';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { useAppTheme } from '../../theme/ThemeProvider';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { TimePicker } from '../../ui/TimePicker';
import { PushPermissionCard } from './PushPermissionCard';
import { usePushPermission, usePushSettings } from './usePush';

const FIRST_HOURS: Hours = { from: '08:30', to: '16:00' };

/** F45 — a teacher's chat alerts, and the hours in which they come. */
export function TeacherNotificationsScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const query = usePushSettings('teacher');
  const permission = usePushPermission();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<keyof Hours | null>(null);
  const settings = query.data;
  const hours = settings?.office_hours ?? null;
  const canAlert = settings?.available && permission !== 'unsupported';

  async function save(change: () => Promise<Partial<PushSettings>>) {
    setBusy(true);
    setError(null);
    try {
      const saved = await change();
      queryClient.setQueryData<PushSettings>(teacherKeys.notifications(), (old) => old && { ...old, ...saved });
    } catch {
      setError(t('parent.notifications.error.save'));
    }
    setBusy(false);
  }

  const saveHours = (next: Hours | null) =>
    save(() => callAuthed<{ office_hours: Hours | null }>((token) => saveOfficeHoursMobile(token, next)));

  function pick(time: string) {
    const next = hours && picking ? { ...hours, [picking]: time } : null;
    setPicking(null);
    if (!next) return;
    if (next.from >= next.to) setError(t('teacher.notifications.hours.order'));
    else void saveHours(next);
  }

  return (
    <Screen tabBar={false} onRefresh={() => void query.refetch()}>
      <ScreenHeader title={t('teacher.notifications.title')} onBack={onBack} />
      <AsyncState
        loading={query.isPending || permission == null}
        error={query.isError && !settings}
        errorMessage={t('parent.notifications.error.load')}
        onRetry={() => void query.refetch()}
      >
        {settings ? (
          <>
            {canAlert ? (
              <PushPermissionCard permission={permission} />
            ) : (
              <Notice tone="info" message={t('parent.notifications.unavailable')} />
            )}
            {error ? <Notice message={error} /> : null}
            <ListGroup inset={false}>
              {canAlert ? (
                <ListRow
                  title={t('teacher.notifications.kind.chat')}
                  subtitle={t('teacher.notifications.hint.chat')}
                  trailing={
                    <Switch
                      value={settings.preferences.chat}
                      disabled={busy || permission !== 'granted'}
                      onValueChange={(chat) =>
                        void save(() =>
                          callAuthed<{ preferences: AlertPreferences }>((token) =>
                            savePushPreferencesMobile(token, { chat }, 'teacher'),
                          ),
                        )
                      }
                      trackColor={{ true: colors.primaryAccent }}
                      accessibilityLabel={t('teacher.notifications.kind.chat')}
                    />
                  }
                />
              ) : null}
              <ListRow
                title={t('teacher.notifications.hours')}
                subtitle={t('teacher.notifications.hours.hint')}
                trailing={
                  <Switch
                    value={hours !== null}
                    disabled={busy}
                    onValueChange={(on) => void saveHours(on ? FIRST_HOURS : null)}
                    trackColor={{ true: colors.primaryAccent }}
                    accessibilityLabel={t('teacher.notifications.hours')}
                  />
                }
              />
              {hours
                ? (['from', 'to'] as const).map((edge) => (
                    <ListRow
                      key={edge}
                      title={t(`teacher.notifications.hours.${edge}`)}
                      meta={hours[edge]}
                      disabled={busy}
                      onPress={() => setPicking(edge)}
                    />
                  ))
                : null}
            </ListGroup>
            <Notice tone="info" message={t('parent.notifications.emergency')} />
          </>
        ) : null}
      </AsyncState>
      {picking && hours ? (
        <TimePicker
          title={t(`teacher.notifications.hours.${picking}`)}
          value={hours[picking]}
          onPick={pick}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </Screen>
  );
}
