import { ScrollView, Text } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';

type ChipRowProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** One choice out of many. Scrolls sideways: there are more than fit on a phone. */
export function ChipRow<T extends string>({ options, value, onChange }: ChipRowProps<T>) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <GlassPressable
            key={option.value}
            haptic="selection"
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            style={[styles.chip, selected && styles.selected]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{option.label}</Text>
          </GlassPressable>
        );
      })}
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  row: { gap: spacing.sm, paddingVertical: 2 },
  chip: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: glass.fieldFill,
  },
  selected: { borderColor: colors.primaryAccent, backgroundColor: colors.primaryAccent },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.text },
  labelSelected: { color: colors.surfaceElevated },
}));
