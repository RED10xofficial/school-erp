import type { ReactNode } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { classSyncHeroSource } from '../assets/images';
import { colors, glass } from '../theme/tokens';

type MobileAmbientBackgroundProps = {
  children: ReactNode;
};

/** Dark hill theme wash — soft hero + blobs so glass panels match auth/switcher. */
export function MobileAmbientBackground({ children }: MobileAmbientBackgroundProps) {
  const { width, height } = useWindowDimensions();

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.heroLayer}>
        <Image
          source={classSyncHeroSource}
          style={{
            position: 'absolute',
            width: width * 1.4,
            height: height * 0.55,
            left: -width * 0.2,
            top: -height * 0.04,
            opacity: 0.38,
          }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <Svg width={width} height={height * 0.55} style={StyleSheet.absoluteFill} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="ambientHeroFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.profileSheet} stopOpacity={0.42} />
              <Stop offset="0.5" stopColor={colors.profileSheet} stopOpacity={0.82} />
              <Stop offset="1" stopColor={colors.profileSheet} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={width} height={height * 0.55} fill="url(#ambientHeroFade)" />
        </Svg>
      </View>
      <View pointerEvents="none" style={[styles.blob, styles.blobPrimary]} />
      <View pointerEvents="none" style={[styles.blob, styles.blobSecondary]} />
      <View pointerEvents="none" style={[styles.blob, styles.blobBottom]} />
      <View style={styles.foreground}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: glass.ambientBase,
  },
  heroLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '55%',
    overflow: 'hidden',
  },
  foreground: {
    flex: 1,
  },
  blob: {
    position: 'absolute',
    borderRadius: 9999,
  },
  blobPrimary: {
    width: glass.ambientBlobLarge,
    height: glass.ambientBlobLarge,
    top: -glass.ambientBlobLarge * 0.4,
    right: -glass.ambientBlobLarge * 0.3,
    backgroundColor: glass.ambientPrimary,
  },
  blobSecondary: {
    width: glass.ambientBlobMedium,
    height: glass.ambientBlobMedium,
    top: '35%',
    left: -glass.ambientBlobMedium * 0.4,
    backgroundColor: glass.ambientSecondary,
  },
  blobBottom: {
    width: glass.ambientBlobMedium,
    height: glass.ambientBlobMedium,
    bottom: -glass.ambientBlobMedium * 0.4,
    right: '10%',
    backgroundColor: glass.ambientPrimary,
  },
});
