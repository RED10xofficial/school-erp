import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { glass as glassTokens } from '../theme/tokens';

type GlassChromeBarProps = {
  children: ReactNode;
  edge?: 'top' | 'bottom';
  style?: StyleProp<ViewStyle>;
};

/** Frosted shell chrome (header / tab bar). Content scrolls underneath in GlassShellFrame. */
export function GlassChromeBar({ children, edge = 'top', style }: GlassChromeBarProps) {
  const borderStyle = edge === 'top' ? styles.borderBottom : styles.borderTop;
  const shineStyle = edge === 'top' ? styles.shineBottom : styles.shineTop;

  return (
    <View style={[styles.wrap, style]}>
      {Platform.OS === 'ios' ? (
        <BlurView
          intensity={glassTokens.blurIntensity}
          tint="systemChromeMaterialLight"
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor:
              Platform.OS === 'ios' ? glassTokens.chromeFill : glassTokens.chromeFillAndroid,
          },
        ]}
      />
      <View pointerEvents="none" style={[styles.shine, shineStyle]} />
      <View pointerEvents="none" style={[styles.hairline, borderStyle]} />
      <View style={styles.content}>{children}</View>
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
