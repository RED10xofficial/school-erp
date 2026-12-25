import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { IndiaFlag } from './DashboardIcons';

type TeacherDashboardHeroProps = {
  roleLabel: string;
};

function BookHeartMark({ size }: { size: number }) {
  const { colors } = useAppTheme();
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

/** Logo, wordmark and flag, then which class this teacher is looking at. */
export function TeacherDashboardHero({ roleLabel }: TeacherDashboardHeroProps) {
  const styles = useStyles();
  const { t } = useTranslation();

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.badge}>
            <BookHeartMark size={22} />
          </View>
          <Text style={styles.brandName}>{t('app.name')}</Text>
        </View>
        <View accessible accessibilityRole="image" accessibilityLabel={t('parent.dashboard.localeFlag')}>
          <IndiaFlag width={36} />
        </View>
      </View>
      <Text style={styles.role}>{roleLabel}</Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  wrap: { gap: spacing.sm },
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
    color: colors.brandText,
  },
  role: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
}));
