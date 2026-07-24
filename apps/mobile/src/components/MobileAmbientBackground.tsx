import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, glass } from '../theme/tokens';

type MobileAmbientBackgroundProps = {
  children: ReactNode;
};

/** Teal wash behind glass chrome — visible through iOS BlurView when content scrolls under bars. */
export function MobileAmbientBackground({ children }: MobileAmbientBackgroundProps) {
  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={styles.baseWash} />
      <View pointerEvents="none" style={[styles.blob, styles.blobPrimary]} />
      <View pointerEvents="none" style={[styles.blob, styles.blobSecondary]} />
      <View pointerEvents="none" style={[styles.blob, styles.blobMuted]} />
      <View style={styles.foreground}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  baseWash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: glass.ambientBase,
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
    top: '32%',
    left: -glass.ambientBlobMedium * 0.45,
    backgroundColor: glass.ambientSecondary,
  },
  blobMuted: {
    width: glass.ambientBlobSmall,
    height: glass.ambientBlobSmall,
    bottom: '12%',
    right: -glass.ambientBlobSmall * 0.15,
    backgroundColor: glass.ambientMuted,
  },
});
