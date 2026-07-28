import type { ReactNode } from 'react';
import { ActivityIndicator, Text, type StyleProp, type ViewStyle } from 'react-native';

import { GlassPressable } from './GlassPressable';
import { GlassPrimaryButtonShell } from './GlassPanel';
import { formStyles } from '../theme/formStyles';
import { colors } from '../theme/tokens';

type GlassPrimaryButtonProps = {
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  children: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Solid primary (WCAG AA) + liquid gloss + haptic. */
export function GlassPrimaryButton({
  onPress,
  disabled = false,
  loading = false,
  children,
  accessibilityLabel,
  style,
}: GlassPrimaryButtonProps) {
  const off = disabled || loading;

  return (
    <GlassPressable
      onPress={onPress}
      disabled={off}
      haptic="medium"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[formStyles.primaryButtonShell, off && formStyles.primaryButtonDisabled, style]}
    >
      {({ pressed }) => (
        <GlassPrimaryButtonShell pressed={pressed && !off}>
          {loading ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : typeof children === 'string' ? (
            <Text style={formStyles.primaryButtonText}>{children}</Text>
          ) : (
            children
          )}
        </GlassPrimaryButtonShell>
      )}
    </GlassPressable>
  );
}

type GlassSecondaryButtonProps = {
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  children: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function GlassSecondaryButton({
  onPress,
  disabled = false,
  loading = false,
  children,
  accessibilityLabel,
  style,
}: GlassSecondaryButtonProps) {
  const off = disabled || loading;

  return (
    <GlassPressable
      onPress={onPress}
      disabled={off}
      haptic="light"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[formStyles.secondaryButton, off && formStyles.primaryButtonDisabled, style]}
    >
      {loading ? (
        <ActivityIndicator color={colors.profileSheetText} />
      ) : typeof children === 'string' ? (
        <Text style={formStyles.secondaryButtonText}>{children}</Text>
      ) : (
        children
      )}
    </GlassPressable>
  );
}
