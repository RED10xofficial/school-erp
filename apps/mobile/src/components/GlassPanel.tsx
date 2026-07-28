import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, glass, radius } from '../theme/tokens';
import { GlassSurface } from './GlassSurface';

type GlassPanelProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Dark frosted panel — liquid glass language (mobile-only). */
export function GlassPanel({ children, style }: GlassPanelProps) {
  return (
    <GlassSurface variant="panel" borderRadius={radius.xl} style={style}>
      {children}
    </GlassSurface>
  );
}

/** Primary CTA — solid primary for AA; glossy glass cap on top. */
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
      <View style={styles.primaryFill} />
      <View pointerEvents="none" style={styles.primarySpecular} />
      <View style={styles.primaryContent}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  primaryWrap: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    minHeight: 48,
    justifyContent: 'center',
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
      },
      android: { elevation: 4 },
    }),
  },
  primaryFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary,
  },
  primarySpecular: {
    position: 'absolute',
    top: 0,
    left: '6%',
    right: '6%',
    height: '42%',
    backgroundColor: glass.liquidSpecular,
    borderBottomLeftRadius: 9999,
    borderBottomRightRadius: 9999,
  },
  primaryContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  primaryPressed: {
    opacity: 0.94,
  },
});
