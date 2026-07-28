import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassBackdrop } from './GlassSurface';
import { glass as glassTokens, spacing } from '../theme/tokens';

type GlassChromeBarProps = {
  children: ReactNode;
  edge?: 'top' | 'bottom';
  style?: StyleProp<ViewStyle>;
};

/** Frosted shell chrome — content scrolls underneath (GlassShellFrame). */
export function GlassChromeBar({ children, edge = 'top', style }: GlassChromeBarProps) {
  const insets = useSafeAreaInsets();
  const borderStyle = edge === 'top' ? styles.borderBottom : styles.borderTop;
  const shineStyle = edge === 'top' ? styles.shineBottom : styles.shineTop;
  const safePad =
    edge === 'top'
      ? { paddingTop: Math.max(insets.top, spacing.sm) }
      : { paddingBottom: Math.max(insets.bottom, spacing.sm) };

  return (
    <View style={[styles.wrap, style]}>
      <GlassBackdrop variant="chrome" />
      <View pointerEvents="none" style={[styles.liquidSheen, edge === 'bottom' && styles.liquidSheenBottom]} />
      <View pointerEvents="none" style={[styles.shine, shineStyle]} />
      <View pointerEvents="none" style={[styles.hairline, borderStyle]} />
      <View style={[styles.content, safePad]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  content: {
    position: 'relative',
  },
  liquidSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
    backgroundColor: glassTokens.liquidSpecular,
    opacity: 0.9,
  },
  liquidSheenBottom: {
    top: undefined,
    bottom: 0,
  },
  shine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: glassTokens.chromeShine,
  },
  shineTop: {
    top: 0,
  },
  shineBottom: {
    bottom: 0,
  },
  hairline: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: glassTokens.chromeBorder,
  },
  borderBottom: {
    bottom: 0,
  },
  borderTop: {
    top: 0,
  },
});
