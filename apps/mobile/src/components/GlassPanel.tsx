import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { colors, radius } from '../theme/tokens';
import { GlassSurface } from './GlassSurface';

type GlassPanelProps = Pick<ViewProps, 'accessibilityRole' | 'accessibilityLiveRegion' | 'accessibilityLabel'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Frosted panel — light liquid glass (mobile-only). */
export function GlassPanel({
  children,
  style,
  accessibilityRole,
  accessibilityLiveRegion,
  accessibilityLabel,
}: GlassPanelProps) {
  return (
    <GlassSurface
      variant="panel"
      borderRadius={radius.glass}
      style={style}
      accessibilityRole={accessibilityRole}
      accessibilityLiveRegion={accessibilityLiveRegion}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </GlassSurface>
  );
}

/** Primary CTA — solid teal pill + thin top gloss (mockup). */
export function GlassPrimaryButtonShell({
  children,
  style,
  pressed,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  pressed?: boolean;
}) {
  return (
    <View style={[styles.primaryWrap, style, pressed && styles.primaryPressed]}>
      <View pointerEvents="none" style={styles.primaryGloss} />
      <View style={styles.primaryContent}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  primaryWrap: {
    borderRadius: radius.full,
    overflow: 'hidden',
    minHeight: 56,
    justifyContent: 'center',
    position: 'relative',
    backgroundColor: colors.primaryBrand,
    ...Platform.select({
      ios: {
        shadowColor: '#005A5A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.28,
        shadowRadius: 12,
      },
      android: { elevation: 5 },
    }),
  },
  primaryGloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  primaryContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  primaryPressed: {
    opacity: 0.94,
  },
});
