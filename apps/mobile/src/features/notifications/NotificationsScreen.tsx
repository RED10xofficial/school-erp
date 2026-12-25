import { useState } from 'react';
import { Linking, Switch, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import {
  savePushPreferencesMobile,
  type AlertKind,
  type AlertPreferences,
  type PushSettings,
} from '../../api/push';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { turnOnPush, usePushPermission, usePushSettings } from './usePush';

const KINDS: AlertKind[] = ['attendance', 'health', 'bus', 'events', 'requests'];

/** F32 — which alerts reach this parent's phone. */
export function NotificationsScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const query = usePushSettings();
  const permission = usePushPermission();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const settings = query.data;
  const usable = settings?.available && permission !== 'unsupported';

  async function change(kind: AlertKind, on: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      const { preferences } = await callAuthed<{ preferences: AlertPreferences }>((token) =>
        savePushPreferencesMobile(token, { [kind]: on }),
      );
      queryClient.setQueryData<PushSettings>(parentKeys.notifications(), (old) => old && { ...old, preferences });
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <Screen tabBar={false} onRefresh={() => void query.refetch()}>
      <ScreenHeader title={t('parent.notifications.title')} onBack={onBack} />
      <AsyncState
        loading={query.isPending || permission == null}
        error={query.isError && !settings}
        errorMessage={t('parent.notifications.error.load')}
        onRetry={() => void query.refetch()}
      >
        {settings && !usable ? <Notice tone="info" message={t('parent.notifications.unavailable')} /> : null}
        {settings && usable ? (
          <>
            {permission === 'granted' ? null : (
              <GlassCard padding="lg" contentStyle={styles.card}>
                <Text style={styles.body}>
                  {t(permission === 'blocked' ? 'parent.notifications.blocked' : 'parent.notifications.off')}
                </Text>
                <GlassButton
                  size="sm"
                  onPress={() =>
                    void (permission === 'blocked'
                      ? Linking.openSettings()
                      : turnOnPush(t('parent.notifications.title')))
                  }
                >
                  {t(permission === 'blocked' ? 'parent.notifications.openSettings' : 'parent.notifications.turnOn')}
                </GlassButton>
              </GlassCard>
            )}
            {failed ? <Notice message={t('parent.notifications.error.save')} /> : null}
            <ListGroup inset={false}>
              {KINDS.map((kind) => (
                <ListRow
                  key={kind}
                  title={t(`parent.notifications.kind.${kind}`)}
                  subtitle={t(`parent.notifications.hint.${kind}`)}
                  trailing={
                    <Switch
                      value={settings.preferences[kind]}
                      disabled={busy || permission !== 'granted'}
                      onValueChange={(on) => void change(kind, on)}
                      trackColor={{ true: colors.primaryAccent }}
                      accessibilityLabel={t(`parent.notifications.kind.${kind}`)}
                    />
                  }
                />
              ))}
            </ListGroup>
            <Text style={styles.note}>{t('parent.notifications.privacy')}</Text>
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.md },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  note: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
