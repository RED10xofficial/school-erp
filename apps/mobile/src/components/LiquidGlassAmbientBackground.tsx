import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { colors, glassLight } from '../theme/tokens';

type LiquidGlassAmbientBackgroundProps = {
  children: ReactNode;
};

/** Cream + teal blobs — fill behind glass, no photo. */
export function LiquidGlassWash() {
  const { width, height } = useWindowDimensions();

  return (
    <View pointerEvents="none" style={[styles.wash, { backgroundColor: colors.surfaceWarm }]}>
      <View style={[styles.blob, styles.blobLarge]} />
      <View style={[styles.blob, styles.blobMedium]} />
      <View
        style={[
          styles.blob,
          styles.blobBottom,
          { right: Math.max(0, width * 0.04) },
          { bottom: -glassLight.ambientBlobMedium * 0.34 + (height - 700) * 0.02 },
        ]}
      />
    </View>
  );
}

export function LiquidGlassAmbientBackground({ children }: LiquidGlassAmbientBackgroundProps) {
  return (
    <View style={styles.root}>
      <LiquidGlassWash />
      <View style={styles.foreground}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.surfaceWarm,
  },
  wash: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  foreground: {
    flex: 1,
  },
  blob: {
    position: 'absolute',
    borderRadius: 9999,
  },
  blobLarge: {
    width: glassLight.ambientBlobLarge,
    height: glassLight.ambientBlobLarge,
    top: -glassLight.ambientBlobLarge * 0.35,
    left: -glassLight.ambientBlobLarge * 0.25,
    backgroundColor: glassLight.ambientPrimary,
  },
  blobMedium: {
    width: glassLight.ambientBlobMedium,
    height: glassLight.ambientBlobMedium,
    top: '35%',
    left: -glassLight.ambientBlobMedium * 0.35,
    backgroundColor: glassLight.ambientSecondary,
  },
  blobBottom: {
    width: glassLight.ambientBlobMedium,
    height: glassLight.ambientBlobMedium,
    bottom: -glassLight.ambientBlobMedium * 0.34,
    right: '10%',
    backgroundColor: glassLight.ambientPrimary,
  },
});
