import { useId, useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

import { GlassSurface } from './GlassSurface';
import { glassFieldStyles } from '../theme/glassFieldStyles';
import { colors } from '../theme/tokens';

type AuthFieldProps = TextInputProps & {
  label: string;
  icon: React.ReactNode;
};

export function AuthField({
  label,
  icon,
  style,
  onFocus,
  onBlur,
  accessibilityLabel,
  placeholder,
  ...props
}: AuthFieldProps) {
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
          <View style={glassFieldStyles.icon}>{icon}</View>
          <TextInput
            {...props}
            placeholder={placeholder}
            accessibilityLabel={a11yLabel}
            accessibilityLabelledBy={labelId}
            style={[glassFieldStyles.input, style]}
            placeholderTextColor={colors.fieldPlaceholder}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
          />
        </View>
      </GlassSurface>
    </View>
  );
}
