import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassChromeBar } from './GlassChromeBar';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

export type ParentTabId = 'home' | 'chat' | 'fees' | 'more';

type ParentTabBarProps = {
  active: ParentTabId;
  onChange: (tab: ParentTabId) => void;
};

const TABS: { id: ParentTabId; labelKey: string }[] = [
  { id: 'home', labelKey: 'parent.tab.home' },
  { id: 'chat', labelKey: 'parent.tab.chat' },
  { id: 'fees', labelKey: 'parent.tab.fees' },
  { id: 'more', labelKey: 'parent.tab.more' },
];

export function ParentTabBar({ active, onChange }: ParentTabBarProps) {
  const { t } = useTranslation();

  return (
    <GlassChromeBar edge="bottom">
      <View style={styles.bar}>
        {TABS.map((tab) => {
          const selected = tab.id === active;
          return (
            <Pressable
              key={tab.id}
              style={styles.tab}
              onPress={() => onChange(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.label, selected ? styles.labelActive : null]}>
                {t(tab.labelKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </GlassChromeBar>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
  },
  tab: {
    flex: 1,
    minHeight: touch.comfort,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  label: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  labelActive: {
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
});
