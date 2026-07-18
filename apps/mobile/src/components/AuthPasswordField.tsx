import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LockIcon } from './AuthIcons';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type AuthPasswordFieldProps = TextInputProps;

export function AuthPasswordField(props: AuthPasswordFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const label = props.accessibilityLabel ?? t('auth.login.password');

  return (
    <View style={styles.wrap}>
      <View style={styles.icon}>
        <LockIcon />
      </View>
      <TextInput
        {...props}
        style={styles.input}
        placeholderTextColor={colors.textMuted}
        secureTextEntry={!visible}
        accessibilityLabel={label}
      />
      <Pressable
        style={styles.toggle}
        onPress={() => setVisible((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={visible ? t('auth.password.hide') : t('auth.password.show')}
      >
        <View style={styles.eye} />
      </Pressable>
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
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
  },
  icon: { width: 24, alignItems: 'center' },
  input: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  toggle: {
    minWidth: touch.min,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eye: {
    width: 20,
    height: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
  },
});
