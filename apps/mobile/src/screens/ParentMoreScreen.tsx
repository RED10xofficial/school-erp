import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentMoreScreenProps = {
  onLogout: () => void;
};

export function ParentMoreScreen({ onLogout }: ParentMoreScreenProps) {
  const { t } = useTranslation();

  return (
    <View style={[styles.root, glassScrollInsets({ tabBar: true, logout: false })]}>
      <Text style={styles.title}>{t('parent.tab.more')}</Text>
      <GlassPanel style={styles.card}>
        <Text style={styles.hint}>{t('shell.page.comingSoon')}</Text>
      </GlassPanel>
      <View style={styles.spacer} />
      <GlassPressable
        haptic="medium"
        onPress={onLogout}
        accessibilityRole="button"
        accessibilityLabel={t('auth.logout')}
      >
        <GlassPanel style={styles.row}>
          <Text style={styles.logoutLabel}>{t('auth.logout')}</Text>
        </GlassPanel>
      </GlassPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    gap: spacing.md,
  },
  spacer: { flex: 1, minHeight: spacing.lg },
  title: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  card: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  hint: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  logoutLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.errorOnDark,
  },
});
