import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Minimum height for multiline fields. */
  minHeight?: number;
  hint?: string;
};

/** Labelled glass text input used by every in-app form. */
export function TextField({ label, minHeight, hint, multiline, onFocus, onBlur, ...input }: TextFieldProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...input}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        placeholderTextColor={colors.fieldPlaceholder}
        accessibilityLabel={input.accessibilityLabel ?? label}
        accessibilityHint={hint}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[styles.input, focused && styles.inputFocused, multiline && styles.multiline, minHeight ? { minHeight } : null]}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  field: { gap: spacing.sm },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.text },
  input: {
    minHeight: touch.comfort,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: glass.fieldFill,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  inputFocused: { borderColor: colors.primaryAccent, backgroundColor: glass.fieldFillFocused },
  multiline: { paddingTop: 14 },
  hint: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
}));
