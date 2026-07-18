import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type AuthFieldProps = TextInputProps & {
  icon: React.ReactNode;
};

export function AuthField({ icon, style, ...props }: AuthFieldProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.icon}>{icon}</View>
      <TextInput
        {...props}
        style={[styles.input, style]}
        placeholderTextColor={colors.textMuted}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touch.comfort,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceSunken,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  icon: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    paddingVertical: spacing.sm,
  },
});
