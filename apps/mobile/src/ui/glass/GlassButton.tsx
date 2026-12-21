import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassBackdrop } from './GlassBackdrop';
import { GlassPressable } from './GlassPressable';

export type GlassButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

type GlassButtonProps = {
  onPress: () => void;
  children: ReactNode;
  variant?: GlassButtonVariant;
  /** `sm` suits row actions; `md` is the full-height CTA. */
  size?: 'md' | 'sm';
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Pill CTA. Primary is solid teal (AA contrast); secondary is frosted glass. Labels wrap for Malayalam. */
export function GlassButton({
  onPress,
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  accessibilityLabel,
  style,
}: GlassButtonProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const inactive = disabled || loading;
  const solid = variant === 'primary';
  const labelColor = solid ? colors.primaryForeground : variant === 'danger' ? colors.errorText : colors.primaryAccent;

  return (
    <GlassPressable
      onPress={onPress}
      disabled={inactive}
      haptic={variant === 'primary' ? 'medium' : 'light'}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={[styles.base, size === 'sm' && styles.small, styles[variant], inactive && styles.inactive, style]}
    >
      {variant === 'secondary' ? <GlassBackdrop material="chip" /> : null}
      {solid ? <View pointerEvents="none" style={styles.gloss} /> : null}
      {loading ? (
        <ActivityIndicator color={labelColor} />
      ) : typeof children === 'string' ? (
        <Text style={[styles.label, size === 'sm' && styles.labelSmall, { color: labelColor }]}>{children}</Text>
      ) : (
        children
      )}
    </GlassPressable>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  base: {
    minHeight: touch.comfort + 8,
    borderRadius: radius.full,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 4,
  },
  primary: {
    backgroundColor: colors.primaryBrand,
    ...Platform.select<ViewStyle>({
      ios: { shadowColor: colors.primaryCtaEnd, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.28, shadowRadius: 12 },
      default: { elevation: 5 },
    }),
  },
  danger: { backgroundColor: colors.errorMuted },
  small: { minHeight: touch.min, paddingHorizontal: spacing.md, paddingVertical: 6 },
  secondary: { borderWidth: 1, borderColor: glass.edgeBorder },
  ghost: { backgroundColor: 'transparent' },
  inactive: { opacity: 0.6 },
  gloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  label: {
    fontSize: typeScale.button + 1,
    fontFamily: fonts.semibold,
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  labelSmall: { fontSize: typeScale.body },
}));
