import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { glassLight, radius as radiusTokens } from '../theme/tokens';

type LiquidGlassCardProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Light frosted card — warm liquid-glass language for splash + welcome (AC 1–2). */
export function LiquidGlassCard({ children, style }: LiquidGlassCardProps) {
  const borderRadius = radiusTokens.xl;

  return (
    <View style={[styles.wrap, { borderRadius }, style]}>
      {Platform.OS === 'ios' ? (
        <BlurView intensity={glassLight.blurIntensity} tint={glassLight.blurTint} style={StyleSheet.absoluteFill} />
      ) : (
        <BlurView
          intensity={glassLight.blurIntensity + 8}
          tint={glassLight.blurTint}
          experimentalBlurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />
      )}

      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glassLight.sheetFill }]} />

      <View pointerEvents="none" style={[styles.specularBand, { borderTopLeftRadius: borderRadius, borderTopRightRadius: borderRadius }]} />
      <View pointerEvents="none" style={styles.liquidSheen} />

      <View pointerEvents="none" style={[styles.hairline, { borderRadius }]} />

      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glassLight.chromeBorder,
  },
  content: {
    position: 'relative',
    padding: 0,
    alignSelf: 'stretch',
    width: '100%',
  },
  hairline: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glassLight.chromeBorder,
  },
  specularBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: glassLight.chromeShine,
    opacity: 0.7,
  },
  liquidSheen: {
    position: 'absolute',
    top: 0,
    left: '8%',
    right: '8%',
    height: '38%',
    backgroundColor: glassLight.liquidSpecular,
    borderBottomLeftRadius: 9999,
    borderBottomRightRadius: 9999,
  },
  // ponytail: keep card simple; upgrade path is to add Android shadow parity + gradient noise.
  // ponytail: addStyle = evolve.
});

