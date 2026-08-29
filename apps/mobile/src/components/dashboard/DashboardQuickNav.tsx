import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CalendarTabIcon, FeesTabIcon, MarksTabIcon, ServicesTabIcon } from '../TabIcons';
import { GlassPanel } from '../GlassPanel';
import { GlassPressable } from '../GlassPressable';
import { colors, radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type QuickNavItem = {
  id: 'timetable' | 'homework' | 'fees' | 'services';
  labelKey: string;
  Icon: typeof CalendarTabIcon;
  onPress?: () => void;
};

type DashboardQuickNavProps = {
  onTimetable?: () => void;
  onHomework?: () => void;
  onFees?: () => void;
  onServices?: () => void;
};

export function DashboardQuickNav({
  onTimetable,
  onHomework,
  onFees,
  onServices,
}: DashboardQuickNavProps) {
  const { t } = useTranslation();

  const items: QuickNavItem[] = [
    {
      id: 'timetable',
      labelKey: 'parent.dashboard.quickNav.timetable',
      Icon: CalendarTabIcon,
      onPress: onTimetable,
    },
    {
      id: 'homework',
      labelKey: 'parent.dashboard.quickNav.homework',
      Icon: MarksTabIcon,
      onPress: onHomework,
    },
    {
      id: 'fees',
      labelKey: 'parent.dashboard.quickNav.fees',
      Icon: FeesTabIcon,
      onPress: onFees,
    },
    {
      id: 'services',
      labelKey: 'parent.dashboard.quickNav.services',
      Icon: ServicesTabIcon,
      onPress: onServices,
    },
  ];

  return (
    <GlassPanel style={styles.wrap}>
      <View style={styles.row}>
        {items.map(({ id, labelKey, Icon, onPress }) => (
          <GlassPressable
            key={id}
            style={styles.item}
            haptic="light"
            onPress={onPress}
            disabled={!onPress}
            accessibilityRole="button"
            accessibilityLabel={t(labelKey)}
          >
            <View style={styles.iconCircle}>
              <Icon color={colors.primaryAccent} size={22} />
            </View>
            <Text style={styles.label}>{t(labelKey)}</Text>
          </GlassPressable>
        ))}
      </View>
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  wrap: {
    padding: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  label: {
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
    textAlign: 'center',
  },
});
