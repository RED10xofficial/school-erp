import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useState } from 'react';
import { Alert, Platform, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MoreTabIcon } from '../icons/TabIcons';
import { splitTabs, type TabItem } from '../../navigation/tabs';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { DOCK } from './dock-metrics';
import { GlassBackdrop } from './GlassBackdrop';
import { GlassOverflowSheet } from './GlassOverflowSheet';
import { GlassPressable } from './GlassPressable';

type GlassTabBarProps = BottomTabBarProps & {
  items: readonly TabItem[];
  /** i18n namespace owning `tab.more` / `tab.overflow`, e.g. `parent` or `teacher`. */
  i18nScope: 'parent' | 'teacher';
};

/** Floating liquid-glass dock. Tabs that do not fit move into an overflow sheet. */
export function GlassTabBar({ state, navigation, items, i18nScope }: GlassTabBarProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [overflowOpen, setOverflowOpen] = useState(false);

  const pillWidth = width - DOCK.horizontalMargin * 2;
  const { visible, overflow } = splitTabs(items, pillWidth - DOCK.innerPadding * 2);
  const activeRoute = state.routes[state.index]?.name;
  const overflowActive = overflow.some((item) => item.route === activeRoute);

  function open(item: TabItem) {
    if (item.comingSoon) {
      Alert.alert(t(item.labelKey), t('shell.page.comingSoon'));
      return;
    }
    const route = state.routes.find((r) => r.name === item.route);
    if (!route) return;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!event.defaultPrevented) navigation.navigate(route.name, route.params);
  }

  return (
    <View
      pointerEvents="box-none"
      style={[styles.anchor, { paddingBottom: Math.max(insets.bottom, spacing.sm) + DOCK.bottomGap }]}
    >
      <View style={[styles.pill, { width: pillWidth }]}>
        <GlassBackdrop material="chrome" />
        <View pointerEvents="none" style={styles.sheen} />
        <View pointerEvents="none" style={styles.rim} />
        <View style={styles.row} accessibilityRole="tablist">
          {visible.map((item) => (
            <TabButton
              key={item.route}
              label={t(item.labelKey)}
              Icon={item.Icon}
              selected={item.route === activeRoute}
              onPress={() => open(item)}
            />
          ))}
          {overflow.length > 0 ? (
            <TabButton
              label={t(`${i18nScope}.tab.more`)}
              Icon={MoreTabIcon}
              selected={overflowActive}
              onPress={() => setOverflowOpen(true)}
            />
          ) : null}
        </View>
      </View>

      <GlassOverflowSheet
        visible={overflowOpen}
        title={t(`${i18nScope}.tab.overflow`)}
        items={overflow}
        activeRoute={activeRoute}
        onClose={() => setOverflowOpen(false)}
        onSelect={open}
      />
    </View>
  );
}

type TabButtonProps = {
  label: string;
  Icon: TabItem['Icon'];
  selected: boolean;
  onPress: () => void;
};

function TabButton({ label, Icon, selected, onPress }: TabButtonProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const tint = selected ? colors.primaryAccent : colors.textMuted;

  return (
    <GlassPressable
      style={styles.tab}
      haptic="selection"
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
    >
      {selected ? <View pointerEvents="none" style={styles.activePill} /> : null}
      <Icon color={tint} size={22} />
      <Text style={[styles.label, selected && styles.labelActive]} numberOfLines={1}>
        {label}
      </Text>
    </GlassPressable>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  anchor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  pill: {
    height: DOCK.pillHeight,
    borderRadius: DOCK.radius,
    borderCurve: 'continuous',
    overflow: 'hidden',
    ...Platform.select<ViewStyle>({
      ios: { shadowColor: glass.shadow, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.6, shadowRadius: 22 },
      default: { elevation: 14 },
    }),
  },
  sheen: {
    position: 'absolute',
    top: 0,
    left: '10%',
    right: '10%',
    height: '42%',
    backgroundColor: glass.liquidSpecular,
    borderBottomLeftRadius: radius.full,
    borderBottomRightRadius: radius.full,
  },
  rim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: DOCK.radius,
    borderWidth: 1,
    borderColor: glass.chromeBorder,
    borderTopColor: glass.chromeShine,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  tab: {
    flex: 1,
    minHeight: touch.comfort,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  activePill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 2,
    right: 2,
    borderRadius: radius.xl,
    borderCurve: 'continuous',
    backgroundColor: colors.primaryMuted,
    opacity: 0.75,
  },
  label: {
    fontSize: typeScale.caption - 1,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  labelActive: { fontFamily: fonts.semibold, color: colors.primaryAccent },
}));
