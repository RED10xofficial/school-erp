import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppearanceToggle } from '../components/AppearanceToggle';
import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { glassScrollInsets } from '../theme/glassInsets';
import { useAppTheme } from '../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentMoreScreenProps = {
  onLogout: () => void;
  onOpenLeave: () => void;
  onOpenAnnouncements: () => void;
  onOpenCalendar: () => void;
  onOpenServices: () => void;
};

export function ParentMoreScreen({
  onLogout,
  onOpenLeave,
  onOpenAnnouncements,
  onOpenCalendar,
  onOpenServices,
}: ParentMoreScreenProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
    >
      <View style={styles.stack}>
        <Text style={[styles.title, { color: colors.text }]}>{t('parent.tab.settings')}</Text>

        <GlassPanel style={styles.appearancePanel}>
          <View style={styles.appearanceInner}>
            <AppearanceToggle />
          </View>
        </GlassPanel>

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenAnnouncements}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.announce.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassPanel>

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenCalendar}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.calendar.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassPanel>

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenLeave}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.leave.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassPanel>

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenServices}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.services.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassPanel>

        <View style={styles.spacer} />

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="medium"
            onPress={onLogout}
            accessibilityRole="button"
            accessibilityLabel={t('auth.logout')}
            style={styles.rowHit}
          >
            <Text style={[styles.logoutLabel, { color: colors.error }]}>{t('auth.logout')}</Text>
          </GlassPressable>
        </GlassPanel>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  stack: { gap: spacing.md, flexGrow: 1 },
  spacer: { flex: 1, minHeight: spacing.lg },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
  },
  appearancePanel: { padding: 0, overflow: 'hidden' },
  appearanceInner: { padding: spacing.lg },
  row: { padding: 0, overflow: 'hidden' },
  rowHit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    minHeight: touch.comfort,
  },
  rowLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
  },
  logoutLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
  },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
  },
});
