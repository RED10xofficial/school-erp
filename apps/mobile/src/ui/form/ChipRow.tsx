import { ScrollView, Text, View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';

type ChipRowProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Show every choice on as many lines as needed, instead of scrolling. */
  wrap?: boolean;
};

/** One choice out of many. Scrolls sideways unless `wrap`: there can be more than fit on a phone. */
export function ChipRow<T extends string>({ options, value, onChange, wrap }: ChipRowProps<T>) {
  const styles = useStyles();
  const chips = options.map((option) => {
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
  });
  return wrap ? (
    <View style={[styles.row, styles.wrapped]} accessibilityRole="tablist">
      {chips}
    </View>
  ) : (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
    >
      {chips}
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  row: { gap: spacing.sm, paddingVertical: 2 },
  wrapped: { flexDirection: 'row', flexWrap: 'wrap' },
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
