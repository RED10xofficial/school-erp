import { useId, useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { EyeIcon, EyeOffIcon, LockIcon } from './AuthIcons';
import { GlassPressable } from './GlassPressable';
import { GlassSurface } from './GlassSurface';
import { glassFieldStyles } from '../theme/glassFieldStyles';
import { colors } from '../theme/tokens';

type AuthPasswordFieldProps = TextInputProps & {
  label: string;
};

export function AuthPasswordField({
  label,
  onFocus,
  onBlur,
  accessibilityLabel,
  placeholder,
  ...props
}: AuthPasswordFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const labelId = useId();
  const a11yLabel = accessibilityLabel ?? label;

  return (
    <View style={glassFieldStyles.group}>
      <Text nativeID={labelId} style={glassFieldStyles.label}>
        {label}
      </Text>
      <GlassSurface
        variant="field"
        liquid={false}
        style={[glassFieldStyles.shell, focused && glassFieldStyles.shellFocused]}
      >
        <View style={glassFieldStyles.row}>
          <View style={glassFieldStyles.icon}>
            <LockIcon />
          </View>
          <TextInput
            {...props}
            placeholder={placeholder}
            style={glassFieldStyles.input}
            placeholderTextColor={colors.fieldPlaceholder}
            secureTextEntry={!visible}
            accessibilityLabel={a11yLabel}
            accessibilityLabelledBy={labelId}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
          />
          <GlassPressable
            style={glassFieldStyles.toggle}
            haptic="selection"
            onPress={() => setVisible((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={visible ? t('auth.password.hide') : t('auth.password.show')}
          >
            {visible ? (
              <EyeOffIcon color={colors.primaryOnDark} />
            ) : (
              <EyeIcon color={colors.fieldPlaceholder} />
            )}
          </GlassPressable>
        </View>
      </GlassSurface>
    </View>
  );
}
