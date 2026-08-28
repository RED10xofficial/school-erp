import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentMoreScreenProps = {
  onLogout: () => void;
  onOpenLeave: () => void;
  onOpenAnnouncements: () => void;
};

export function ParentMoreScreen({
  onLogout,
  onOpenLeave,
  onOpenAnnouncements,
}: ParentMoreScreenProps) {
  const { t } = useTranslation();

  return (
    <View style={[styles.root, glassScrollInsets({ tabBar: true, logout: false })]}>
      <Text style={styles.title}>{t('parent.tab.more')}</Text>
      <GlassPressable haptic="light" onPress={onOpenAnnouncements} accessibilityRole="button">
        <GlassPanel style={styles.row}>
          <Text style={styles.rowLabel}>{t('parent.announce.title')}</Text>
          <Text style={styles.chevron}>›</Text>
        </GlassPanel>
      </GlassPressable>
      <GlassPressable haptic="light" onPress={onOpenLeave} accessibilityRole="button">
        <GlassPanel style={styles.row}>
          <Text style={styles.rowLabel}>{t('parent.leave.title')}</Text>
          <Text style={styles.chevron}>›</Text>
        </GlassPanel>
      </GlassPressable>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  rowLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  logoutLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.errorOnDark,
  },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
});
