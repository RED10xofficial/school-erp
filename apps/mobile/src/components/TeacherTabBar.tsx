import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassChromeBar } from './GlassChromeBar';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

export type TeacherTabId = 'attendance' | 'chat' | 'more';

type TeacherTabBarProps = {
  active: TeacherTabId;
  onChange: (tab: TeacherTabId) => void;
};

const TABS: { id: TeacherTabId; labelKey: string }[] = [
  { id: 'attendance', labelKey: 'teacher.tab.attendance' },
  { id: 'chat', labelKey: 'teacher.tab.chat' },
  { id: 'more', labelKey: 'teacher.tab.more' },
];

export function TeacherTabBar({ active, onChange }: TeacherTabBarProps) {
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
    color: colors.profileSheetMuted,
  },
  labelActive: {
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
});
