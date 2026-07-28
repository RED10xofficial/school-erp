import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { GlassPressable } from './GlassPressable';
import { GlassBackdrop } from './GlassSurface';

import {
  ChatTabIcon,
  FeesTabIcon,
  HomeTabIcon,
  MoreTabIcon,
  PlusTabIcon,
} from './TabIcons';
import { colors, glass, spacing, touch } from '../theme/tokens';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type ParentTabId = 'home' | 'chat' | 'fees' | 'more';

/** Total vertical space the dock occupies (for scroll insets). */
export const PARENT_DOCK_SCROLL_INSET = 92;

type ParentTabBarProps = {
  active: ParentTabId;
  onChange: (tab: ParentTabId) => void;
  onCenterPress: () => void;
  width: number;
};

const SIDE_TABS = [
  { id: 'home' as const, labelKey: 'parent.tab.home', Icon: HomeTabIcon },
  { id: 'chat' as const, labelKey: 'parent.tab.chat', Icon: ChatTabIcon },
  { id: 'fees' as const, labelKey: 'parent.tab.fees', Icon: FeesTabIcon },
  { id: 'more' as const, labelKey: 'parent.tab.more', Icon: MoreTabIcon },
];

const FAB = 58;
const NOTCH_R = 34;
const TOP_RADIUS = 28;
const BAR_BODY = 56;

/** Top edge semicircle notch — reference dock cutout. */
function dockShapePath(width: number, totalHeight: number) {
  const cx = width / 2;
  const top = 0;
  const h = totalHeight;
  const r = TOP_RADIUS;
  const nr = NOTCH_R;
  return [
    `M 0 ${h}`,
    `L 0 ${top + r}`,
    `Q 0 ${top} ${r} ${top}`,
    `L ${cx - nr} ${top}`,
    `A ${nr} ${nr} 0 0 1 ${cx + nr} ${top}`,
    `L ${width - r} ${top}`,
    `Q ${width} ${top} ${width} ${top + r}`,
    `L ${width} ${h}`,
    `Z`,
  ].join(' ');
}

/** Reference-style dock: full width, flush bottom, center notch + FAB. */
export function ParentTabBar({ active, onChange, onCenterPress, width }: ParentTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const left = SIDE_TABS.slice(0, 2);
  const right = SIDE_TABS.slice(2);
  const safeBottom = Math.max(insets.bottom, spacing.sm);
  const totalHeight = BAR_BODY + safeBottom;
  const path = dockShapePath(width, totalHeight);

  return (
    <View style={[styles.wrap, { width, height: totalHeight + FAB / 2 }]}>
      <View style={[styles.dockLayer, { height: totalHeight }]}>
        <GlassBackdrop variant="chrome" />
        <Svg width={width} height={totalHeight} style={StyleSheet.absoluteFill}>
          <Path d={path} fill={glass.dockFill} stroke={glass.chromeBorder} strokeWidth={1} />
        </Svg>

        <View style={[styles.row, { paddingBottom: safeBottom }]}>
          {left.map((tab) => {
            const selected = tab.id === active;
            const { Icon } = tab;
            return (
              <GlassPressable
                key={tab.id}
                style={styles.tab}
                haptic="selection"
                onPress={() => onChange(tab.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={t(tab.labelKey)}
              >
                <Icon
                  color={selected ? colors.primaryOnDark : colors.profileSheetMuted}
                  size={24}
                />
              </GlassPressable>
            );
          })}

          <View style={styles.centerSlot} />

          {right.map((tab) => {
            const selected = tab.id === active;
            const { Icon } = tab;
            return (
              <GlassPressable
                key={tab.id}
                style={styles.tab}
                haptic="selection"
                onPress={() => onChange(tab.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={t(tab.labelKey)}
              >
                <Icon
                  color={selected ? colors.primaryOnDark : colors.profileSheetMuted}
                  size={24}
                />
              </GlassPressable>
            );
          })}
        </View>
      </View>

      <GlassPressable
        style={[
          styles.fab,
          { left: width / 2 - FAB / 2, top: NOTCH_R - FAB / 2 },
        ]}
        haptic="medium"
        onPress={onCenterPress}
        accessibilityRole="button"
        accessibilityLabel={t('parent.dock.compose')}
      >
        <PlusTabIcon color={colors.primaryForeground} size={26} />
      </GlassPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
  },
  dockLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touch.min,
  },
  tabPressed: { opacity: 0.75 },
  centerSlot: {
    width: NOTCH_R * 2 + spacing.sm,
  },
  fab: {
    position: 'absolute',
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: glass.ambientBase,
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.4,
        shadowRadius: 12,
      },
      android: { elevation: 10 },
    }),
  },
  fabPressed: { opacity: 0.92, transform: [{ scale: 0.96 }] },
});
