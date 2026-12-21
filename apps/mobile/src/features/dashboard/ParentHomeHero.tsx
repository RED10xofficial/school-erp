import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { LinkedChildSummary } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { BookHeartMark } from '../../ui/brand/ClassSyncMark';
import { ChildChip } from '../children/ChildChip';

type ParentHomeHeroProps = {
  child: LinkedChildSummary;
  greetingSubtextMl: string;
  onSwitchChild?: () => void;
};

const GREETING_KEYS = {
  morning: 'parent.dashboard.greetingMorning',
  afternoon: 'parent.dashboard.greetingAfternoon',
  evening: 'parent.dashboard.greetingEvening',
} as const;

function greetingSlot(): keyof typeof GREETING_KEYS {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

/** Brand line, active-child chip, and time-of-day greeting. */
export function ParentHomeHero({ child, greetingSubtextMl, onSwitchChild }: ParentHomeHeroProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const firstName = child.display_name.split(/\s+/)[0] ?? child.display_name;

  return (
    <View style={styles.wrap}>
      <View style={styles.brandRow}>
        <View style={styles.badge}>
          <BookHeartMark size={18} />
        </View>
        <Text style={styles.brand}>{t('app.name')}</Text>
      </View>
      <View style={styles.greeting}>
        <Text style={styles.title} accessibilityRole="header">
          {t(GREETING_KEYS[greetingSlot()], { name: firstName })}
        </Text>
        {greetingSubtextMl ? <Text style={styles.subtitle}>{greetingSubtextMl}</Text> : null}
      </View>
      <ChildChip child={child} onSwitch={onSwitchChild} />
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  wrap: { gap: spacing.md },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primaryBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.primaryAccent },
  greeting: { gap: 4 },
  title: {
    fontSize: typeScale.largeTitle,
    lineHeight: typeScale.largeTitle * 1.2,
    fontFamily: fonts.semibold,
    color: colors.text,
    letterSpacing: -0.4,
  },
  subtitle: { fontSize: typeScale.body, lineHeight: typeScale.body * 1.45, fontFamily: fonts.regular, color: colors.textMuted },
}));
