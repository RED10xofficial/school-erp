import { Text, View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';

type ChoiceRowProps = { label: string; hint?: string; selected: boolean; onPress: () => void };

/** One answer of a question where only one can be chosen. */
export function ChoiceRow({ label, hint, selected, onPress }: ChoiceRowProps) {
  const styles = useStyles();
  return (
    <GlassPressable
      haptic="selection"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      style={[styles.choice, selected && styles.choiceSelected]}
    >
      <View style={[styles.radio, selected && styles.radioSelected]} />
      <View style={styles.choiceText}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    </GlassPressable>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touch.comfort,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: glass.fieldFill,
  },
  choiceSelected: { borderColor: colors.primaryAccent, backgroundColor: glass.fieldFillFocused },
  choiceText: { flex: 1, gap: 2 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.textTertiary },
  radioSelected: { borderWidth: 6, borderColor: colors.primaryAccent },
  label: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.text },
  hint: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
