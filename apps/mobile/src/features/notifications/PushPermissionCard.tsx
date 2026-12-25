import { Linking, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PushPermission } from '../../lib/push';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { turnOnPush } from './usePush';

/** Shown while this phone does not let the app send alerts. */
export function PushPermissionCard({ permission }: { permission: PushPermission | null }) {
  const { t } = useTranslation();
  const styles = useStyles();
  if (permission === 'granted') return null;
  const blocked = permission === 'blocked';
  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      <Text style={styles.body}>{t(blocked ? 'parent.notifications.blocked' : 'parent.notifications.off')}</Text>
      <GlassButton
        size="sm"
        onPress={() => void (blocked ? Linking.openSettings() : turnOnPush(t('parent.notifications.title')))}
      >
        {t(blocked ? 'parent.notifications.openSettings' : 'parent.notifications.turnOn')}
      </GlassButton>
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.md },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
}));
