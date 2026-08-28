import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPressable } from './GlassPressable';
import { GlassBackdrop } from './GlassSurface';
import { MoreTabIcon } from './TabIcons';
import {
  isParentNavOverflowed,
  PARENT_NAV_ITEMS,
  splitParentNav,
  type ParentNavId,
} from '../navigation/parentNav';
import { colors, glass, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

/** Pill body height (excludes safe-area padding below the dock). */
export const PARENT_DOCK_PILL_HEIGHT = 56;
const DOCK_H_MARGIN = 14;
const DOCK_BOTTOM_GAP = 8;
const PILL_RADIUS = 28;

/** Scroll padding: pill + float gap + typical home-indicator inset. */
export const PARENT_DOCK_SCROLL_INSET =
  PARENT_DOCK_PILL_HEIGHT + DOCK_BOTTOM_GAP + DOCK_H_MARGIN + 28;

type ParentTabBarProps = {
  active: ParentNavId;
  width: number;
  onChange: (tab: ParentNavId) => void;
  onOverflowPress: () => void;
};

function dockTopPath(width: number) {
  const r = PILL_RADIUS;
  const h = 3;
  return [
    `M 0 ${h + r}`,
    `Q 0 ${h} ${r} ${h}`,
    `L ${width - r} ${h}`,
    `Q ${width} ${h} ${width} ${h + r}`,
  ].join(' ');
}

function ParentTabButton({
  id,
  selected,
  onPress,
}: {
  id: ParentNavId;
  selected: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { Icon, labelKey } = PARENT_NAV_ITEMS[id];
  const tint = selected ? colors.primaryAccent : colors.textMuted;

  return (
    <GlassPressable
      style={styles.tab}
      haptic="selection"
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={t(labelKey)}
    >
      {selected ? <View style={styles.activePill} pointerEvents="none" /> : null}
      <Icon color={tint} size={22} />
      <Text style={[styles.label, selected ? styles.labelActive : null]} numberOfLines={1}>
        {t(labelKey)}
      </Text>
    </GlassPressable>
  );
}

/** Floating glass pill dock — curved, separated from content, flush above home indicator. */
export function ParentTabBar({ active, width, onChange, onOverflowPress }: ParentTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const pillWidth = width - DOCK_H_MARGIN * 2;
  const { visible, overflow } = splitParentNav(pillWidth);
  const overflowSelected = isParentNavOverflowed(active, overflow);
  const safeBottom = Math.max(insets.bottom, spacing.sm);

  return (
    <View
      style={[styles.anchor, { paddingBottom: safeBottom + DOCK_BOTTOM_GAP, paddingHorizontal: DOCK_H_MARGIN }]}
      pointerEvents="box-none"
    >
      <View style={[styles.pill, { width: pillWidth }]}>
        <GlassBackdrop variant="chrome" />
        <View pointerEvents="none" style={styles.liquidSheen} />
        <Svg width={pillWidth} height={6} style={styles.topArc} pointerEvents="none">
          <Path d={dockTopPath(pillWidth)} fill="none" stroke={glass.chromeShine} strokeWidth={1.5} />
        </Svg>
        <View pointerEvents="none" style={styles.rim} />

        <View style={styles.bar}>
          {visible.map((id) => (
            <ParentTabButton
              key={id}
              id={id}
              selected={active === id}
              onPress={() => onChange(id)}
            />
          ))}

          {overflow.length > 0 ? (
            <GlassPressable
              style={styles.tab}
              haptic="selection"
              onPress={onOverflowPress}
              accessibilityRole="button"
              accessibilityState={{ selected: overflowSelected }}
              accessibilityLabel={t('parent.tab.overflow')}
            >
              {overflowSelected ? <View style={styles.activePill} pointerEvents="none" /> : null}
              <MoreTabIcon
                color={overflowSelected ? colors.primaryAccent : colors.textMuted}
                size={22}
              />
              <Text
                style={[styles.label, overflowSelected ? styles.labelActive : null]}
                numberOfLines={1}
              >
                {t('parent.tab.more')}
              </Text>
            </GlassPressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    alignSelf: 'stretch',
  },
  pill: {
    height: PARENT_DOCK_PILL_HEIGHT,
    borderRadius: PILL_RADIUS,
    overflow: 'hidden',
    borderCurve: 'continuous',
    ...Platform.select({
      ios: {
        shadowColor: '#0A4F48',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.22,
        shadowRadius: 20,
      },
      android: { elevation: 14 },
    }),
  },
  liquidSheen: {
    position: 'absolute',
    top: 0,
    left: '10%',
    right: '10%',
    height: '42%',
    backgroundColor: glass.liquidSpecular,
    borderBottomLeftRadius: 9999,
    borderBottomRightRadius: 9999,
    opacity: 0.85,
  },
  topArc: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  rim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: PILL_RADIUS,
    borderWidth: 1,
    borderColor: glass.chromeBorder,
  },
  bar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: touch.comfort,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  activePill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 2,
    right: 2,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 117, 110, 0.1)',
    borderCurve: 'continuous',
  },
  label: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  labelActive: {
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
  },
});
