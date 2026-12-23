import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { FeesTabIcon, HomeworkTabIcon, TimetableTabIcon } from '../../ui/icons/TabIcons';
import { dashboardTones } from './dashboard-theme';

type DashboardQuickNavProps = {
  onTimetable?: () => void;
  onHomework?: () => void;
  onFees?: () => void;
};

/** Timetable, homework and fee: a round icon with its label underneath, straight on the wash. */
export function DashboardQuickNav({ onTimetable, onHomework, onFees }: DashboardQuickNavProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { accent } = dashboardTones(useAppTheme());
  const items = [
    { key: 'parent.dashboard.quickNav.timetable', Icon: TimetableTabIcon, onPress: onTimetable },
    { key: 'parent.dashboard.quickNav.homework', Icon: HomeworkTabIcon, onPress: onHomework },
    { key: 'parent.dashboard.quickNav.fees', Icon: FeesTabIcon, onPress: onFees },
  ];

  return (
    <View style={styles.row}>
      {items.map(({ key, Icon, onPress }) => (
        <GlassPressable
          key={key}
          style={styles.item}
          onPress={onPress}
          disabled={!onPress}
          accessibilityRole="button"
          accessibilityLabel={t(key)}
        >
          <View style={styles.icon}>
            <Icon color={accent} size={26} />
          </View>
          <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {t(key)}
          </Text>
        </GlassPressable>
      ))}
    </View>
  );
}

const useStyles = createThemedStyles((theme) => {
  const tones = dashboardTones(theme);
  return {
    row: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
    item: { flex: 1, alignItems: 'center', gap: 7 },
    icon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tones.controlFill,
      boxShadow: tones.cardShadow,
    },
    label: { fontSize: 14, fontFamily: fonts.semibold, color: tones.ink, textAlign: 'center' },
  };
});
