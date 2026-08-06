import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ClassSyncMark } from './ClassSyncMark';
import { GlassPanel } from './GlassPanel';
import { GlassPressable } from './GlassPressable';
import { colors, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentHomeHeroProps = {
  greetingName: string;
  achievementValue: string;
  statusLabel: string;
  classLine: string;
  onOpenMarks?: () => void;
  onOpenAttendance?: () => void;
};

export function ParentHomeHero({
  greetingName,
  achievementValue,
  statusLabel,
  classLine,
  onOpenMarks,
  onOpenAttendance,
}: ParentHomeHeroProps) {
  const { t } = useTranslation();
  return (
    <>
      <ClassSyncMark name={t('app.name')} compact />
      <Text style={styles.greeting}>
        {t('parent.dashboard.greetingMorning', { name: greetingName })}
        {' 👋'}
      </Text>
      <Text style={styles.greetingSub}>{t('parent.dashboard.greeting')}</Text>
      <View style={styles.statRow}>
        <GlassPressable haptic="light" onPress={onOpenMarks} disabled={!onOpenMarks} style={styles.statHit}>
          <GlassPanel style={styles.statCard}>
            <Text style={styles.statValue}>{achievementValue}</Text>
            <Text style={styles.statLabel}>{t('parent.dashboard.score')}</Text>
          </GlassPanel>
        </GlassPressable>
        <GlassPressable
          haptic="light"
          onPress={onOpenAttendance}
          disabled={!onOpenAttendance}
          style={styles.statHit}
        >
          <GlassPanel style={styles.statCard}>
            <Text style={styles.statValue}>{statusLabel}</Text>
            <Text style={styles.statLabel}>{t('parent.dashboard.attendance')}</Text>
          </GlassPanel>
        </GlassPressable>
        <GlassPanel style={styles.statCard}>
          <Text style={styles.statValue}>{classLine}</Text>
          <Text style={styles.statLabel}>{t('parent.dashboard.todayInClass')}</Text>
        </GlassPanel>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  greeting: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  greetingSub: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    marginTop: -spacing.sm,
  },
  statRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statHit: {
    flex: 1,
  },
  statCard: {
    flex: 1,
    minHeight: 88,
    padding: spacing.sm,
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
    textAlign: 'center',
  },
  statLabel: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
