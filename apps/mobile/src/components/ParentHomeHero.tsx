import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { colors, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentHomeHeroProps = {
  studentName: string;
  greetingSubtextMl: string;
};

function BookHeartMark({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden>
      <Path
        d="M8 16c0-1.4 1-2.6 2.4-3C14.2 12 18.4 13.2 22 16v20c-3.8-2.4-7.8-3.4-11.6-2.6C8.8 33.8 8 35 8 36.4V16Z"
        fill={colors.primaryForeground}
      />
      <Path
        d="M40 16c0-1.4-1-2.6-2.4-3C33.8 12 29.6 13.2 26 16v20c3.8-2.4 7.8-3.4 11.6-2.6 1.6.4 2.4 1.6 2.4 3V16Z"
        fill={colors.primaryForeground}
      />
      <Path
        d="M24 8.2c.7-1.2 2.2-1.7 3.5-1.1 1.4.6 2 2.2 1.6 3.6-.3.9-1 1.6-1.8 2.1L24 15l-3.3-2.2c-.8-.5-1.5-1.2-1.8-2.1-.4-1.4.2-3 1.6-3.6 1.3-.6 2.8-.1 3.5 1.1Z"
        fill={colors.primaryForeground}
      />
    </Svg>
  );
}

function timeGreetingKey(): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

export function ParentHomeHero({ studentName, greetingSubtextMl }: ParentHomeHeroProps) {
  const { t } = useTranslation();
  const slot = timeGreetingKey();
  const greetingKeys = {
    morning: 'parent.dashboard.greetingMorning',
    afternoon: 'parent.dashboard.greetingAfternoon',
    evening: 'parent.dashboard.greetingEvening',
  } as const;

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.badge}>
            <BookHeartMark size={22} />
          </View>
          <Text style={styles.brandName}>{t('app.name')}</Text>
        </View>
        <Text style={styles.flag} accessibilityLabel={t('parent.dashboard.localeFlag')}>
          🇮🇳
        </Text>
      </View>
      <Text style={styles.greeting}>
        {t(greetingKeys[slot], { name: studentName })}
        {' 👋'}
      </Text>
      <Text style={styles.greetingSub}>{greetingSubtextMl}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.primaryBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  flag: {
    fontSize: 22,
    marginTop: spacing.sm,
  },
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
    lineHeight: typeScale.link * 1.5,
  },
});
