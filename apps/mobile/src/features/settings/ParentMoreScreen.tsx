import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppearanceToggle } from './AppearanceToggle';
import { LanguageSwitcher } from '../../ui/brand/LanguageSwitcher';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { glassScrollInsets } from '../../theme/glassInsets';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type ParentMoreScreenProps = {
  onLogout: () => void;
  onOpenLeave: () => void;
  onOpenInbox: () => void;
  onOpenCalendar: () => void;
  onOpenServices: () => void;
  onOpenCertificates: () => void;
  onOpenCases: () => void;
  onOpenNotifications: () => void;
  onOpenHelp: () => void;
  onOpenPrivacy: () => void;
};

export function ParentMoreScreen({
  onLogout,
  onOpenLeave,
  onOpenInbox,
  onOpenCalendar,
  onOpenServices,
  onOpenCertificates,
  onOpenCases,
  onOpenNotifications,
  onOpenHelp,
  onOpenPrivacy,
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

        <GlassCard style={styles.appearancePanel}>
          <View style={styles.appearanceInner}>
            <AppearanceToggle />
            <View style={styles.language}>
              <Text style={[styles.languageLabel, { color: colors.text }]}>{t('locale.group')}</Text>
              <LanguageSwitcher />
            </View>
          </View>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenInbox}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.inbox.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenCalendar}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.calendar.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenLeave}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.leave.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenServices}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.services.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenCertificates}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.certificates.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenCases}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('cases.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenNotifications}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.notifications.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="light"
            onPress={onOpenPrivacy}
            accessibilityRole="button"
            style={styles.rowHit}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('parent.privacy.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <GlassCard style={styles.row}>
          <GlassPressable haptic="light" onPress={onOpenHelp} accessibilityRole="button" style={styles.rowHit}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('help.title')}</Text>
            <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
          </GlassPressable>
        </GlassCard>

        <View style={styles.spacer} />

        <GlassCard style={styles.row}>
          <GlassPressable
            haptic="medium"
            onPress={onLogout}
            accessibilityRole="button"
            accessibilityLabel={t('auth.logout')}
            style={styles.rowHit}
          >
            <Text style={[styles.logoutLabel, { color: colors.error }]}>{t('auth.logout')}</Text>
          </GlassPressable>
        </GlassCard>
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
  appearanceInner: { padding: spacing.lg, gap: spacing.md },
  language: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  languageLabel: { flexShrink: 1, fontSize: typeScale.link, fontFamily: fonts.semibold },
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
