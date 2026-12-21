import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ActiveMode } from '../api/auth';
import { useSession } from '../providers/SessionProvider';
import { ModeSelectScreen } from '../features/auth/ModeSelectScreen';
import { createThemedStyles } from '../theme/createThemedStyles';
import { spacing } from '../theme/tokens';
import { fonts } from '../theme/typography';
import { GlassBackground } from '../ui/glass/GlassBackground';

/** Dual-role accounts pick Teacher or Parent mode before entering either navigator. */
export function ModeSelectGate({ availableModes }: { availableModes: ActiveMode[] }) {
  const { t } = useTranslation();
  const { refresh } = useSession();
  const styles = useStyles();

  return (
    <GlassBackground>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <Text style={styles.title} accessibilityRole="header">
          {t('app.name')}
        </Text>
        <View style={styles.body}>
          <ModeSelectScreen availableModes={availableModes} onSuccess={refresh} />
        </View>
      </SafeAreaView>
    </GlassBackground>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  safe: { flex: 1 },
  title: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    fontSize: 18,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  body: { flex: 1 },
}));
