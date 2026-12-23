import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { fonts } from '../../theme/typography';
import { BookHeartMark } from '../../ui/brand/ClassSyncMark';
import { dashboardTones } from './dashboard-theme';
import { BrandDisc } from './DashboardCard';
import { IndiaFlag } from './DashboardIcons';

/** Logo, wordmark and flag. */
export function ParentHomeHero() {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <BrandDisc size={40}>
        <BookHeartMark size={27} />
      </BrandDisc>
      <Text
        style={styles.brand}
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        accessibilityRole="header"
      >
        {t('app.name')}
      </Text>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('parent.dashboard.localeFlag')}
      >
        <IndiaFlag width={33} />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((theme) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  brand: {
    flex: 1,
    fontSize: 24,
    fontFamily: fonts.semibold,
    color: dashboardTones(theme).accent,
    letterSpacing: -0.4,
  },
}));
