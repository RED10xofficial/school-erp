import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { useAppTheme } from '../theme/ThemeProvider';

type LiquidGlassAmbientBackgroundProps = {
  children: ReactNode;
};

/** Cream or dark teal blobs — fill behind glass, no photo. */
export function LiquidGlassWash() {
  const { width, height } = useWindowDimensions();
  const { colors, glass } = useAppTheme();

  return (
    <View pointerEvents="none" style={[styles.wash, { backgroundColor: colors.surfaceWarm }]}>
      <View
        style={[
          styles.blob,
          {
            width: glass.ambientBlobLarge,
            height: glass.ambientBlobLarge,
            top: -glass.ambientBlobLarge * 0.35,
            left: -glass.ambientBlobLarge * 0.25,
            backgroundColor: glass.ambientPrimary,
          },
        ]}
      />
      <View
        style={[
          styles.blob,
          {
            width: glass.ambientBlobMedium,
            height: glass.ambientBlobMedium,
            top: '35%',
            left: -glass.ambientBlobMedium * 0.35,
            backgroundColor: glass.ambientSecondary,
          },
        ]}
      />
      <View
        style={[
          styles.blob,
          {
            width: glass.ambientBlobMedium,
            height: glass.ambientBlobMedium,
            right: Math.max(0, width * 0.04),
            bottom: -glass.ambientBlobMedium * 0.34 + (height - 700) * 0.02,
            backgroundColor: glass.ambientPrimary,
          },
        ]}
      />
    </View>
  );
}

export function LiquidGlassAmbientBackground({ children }: LiquidGlassAmbientBackgroundProps) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceWarm }]}>
      <LiquidGlassWash />
      <View style={styles.foreground}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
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
});
