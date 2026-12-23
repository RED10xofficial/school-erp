import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { radius, spacing } from '../../theme/tokens';
import { GlassPressable } from './GlassPressable';
import { GlassSurface, type GlassSurfaceProps } from './GlassSurface';

const PADDING = { none: 0, sm: spacing.sm, md: spacing.md, lg: spacing.lg } as const;

type GlassCardProps = Omit<GlassSurfaceProps, 'contentStyle' | 'children'> & {
  children: ReactNode;
  padding?: keyof typeof PADDING;
  contentStyle?: StyleProp<ViewStyle>;
  /** Makes the whole card a button; requires `accessibilityLabel`. */
  onPress?: () => void;
};

/** Standard content card on the liquid-glass shell. */
export function GlassCard({
  children,
  padding = 'none',
  contentStyle,
  onPress,
  accessibilityLabel,
  ...surface
}: GlassCardProps) {
  // Without inner padding or layout, children sit directly in the surface so `style` can space them.
  const inner =
    padding === 'none' && !contentStyle ? undefined : [{ padding: PADDING[padding] }, contentStyle];

  if (!onPress) {
    return (
      <GlassSurface borderRadius={radius.glass} contentStyle={inner} accessibilityLabel={accessibilityLabel} {...surface}>
        {children}
      </GlassSurface>
    );
  }

  return (
    <GlassPressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <GlassSurface borderRadius={radius.glass} contentStyle={inner} {...surface}>
        {children}
      </GlassSurface>
    </GlassPressable>
  );
}
