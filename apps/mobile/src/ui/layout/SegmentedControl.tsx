import { Text, View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';

type SegmentedControlProps<T extends string> = {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
};

/** Mutually exclusive view switch (month / week / day, list filters). */
export function SegmentedControl<T extends string>({ options, value, onChange }: SegmentedControlProps<T>) {
  const styles = useStyles();

  return (
    <View style={styles.track} accessibilityRole="tablist">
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
            style={[styles.segment, selected && styles.selected]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
              {option.label}
            </Text>
          </GlassPressable>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  track: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: glass.chartTrack,
  },
  segment: {
    flex: 1,
    minHeight: touch.min - 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md + 2,
    borderCurve: 'continuous',
    paddingHorizontal: 8,
  },
  selected: {
    backgroundColor: colors.surfaceElevated,
    shadowColor: glass.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 2,
  },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.textMuted },
  labelSelected: { color: colors.text },
}));
