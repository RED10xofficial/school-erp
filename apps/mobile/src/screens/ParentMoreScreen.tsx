import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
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

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
    >
      <View style={styles.stack}>
        <Text style={styles.title}>{t('parent.tab.settings')}</Text>

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenAnnouncements}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={styles.rowLabel}>{t('parent.announce.title')}</Text>
            <Text style={styles.chevron}>›</Text>
          </GlassPressable>
        </GlassPanel>

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenCalendar}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={styles.rowLabel}>{t('parent.calendar.title')}</Text>
            <Text style={styles.chevron}>›</Text>
          </GlassPressable>
        </GlassPanel>

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenLeave}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={styles.rowLabel}>{t('parent.leave.title')}</Text>
            <Text style={styles.chevron}>›</Text>
          </GlassPressable>
        </GlassPanel>

        <GlassPanel style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenServices}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={styles.rowLabel}>{t('parent.services.title')}</Text>
            <Text style={styles.chevron}>›</Text>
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
            <Text style={styles.logoutLabel}>{t('auth.logout')}</Text>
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
    color: colors.text,
  },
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
    color: colors.text,
  },
  logoutLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.error,
  },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
});
