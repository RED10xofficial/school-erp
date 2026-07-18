import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { LinkedChildSummary } from '../lib/api';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ChildSwitcherChipProps = {
  child: LinkedChildSummary | null;
  multiChild: boolean;
  onPress: () => void;
};

export function ChildSwitcherChip({ child, multiChild, onPress }: ChildSwitcherChipProps) {
  const { t } = useTranslation();
  if (!child) return null;

  const label = `${child.display_name} · ${child.class_name}`;

  if (!multiChild) {
    return (
      <View style={styles.chipStatic} accessibilityRole="text">
        <Text style={styles.chipText} numberOfLines={1}>
          {label}
        </Text>
      </View>
    );
  }

  return (
    <Pressable
      style={styles.chip}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('parent.switch.title')}
    >
      <Text style={styles.chipText} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.chevron}>▾</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: '70%',
    minHeight: touch.min,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
  },
  chipStatic: {
    maxWidth: '70%',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
  },
  chipText: {
    flexShrink: 1,
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  chevron: {
    fontSize: typeScale.link,
    color: colors.primary,
  },
});
