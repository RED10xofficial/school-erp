import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';

import { useAppTheme } from '../../theme/ThemeProvider';
import { TempleWash } from './TempleWash';

type Blob = { size: number; color: string; position: ViewStyle };

/** What the glass refracts: the temple wash in light mode, soft teal light pools in dark mode. */
export function GlassBackground({ children }: { children?: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const { appearance, colors, glass } = useAppTheme();
  const large = glass.ambientBlobLarge;
  const medium = glass.ambientBlobMedium;

  const blobs: Blob[] = [
    {
      size: large,
      color: glass.ambientPrimary,
      position: { top: -large * 0.35, left: -large * 0.25 },
    },
    {
      size: medium,
      color: glass.ambientSecondary,
      position: { top: height * 0.35, left: -medium * 0.35 },
    },
    {
      size: medium,
      color: glass.ambientPrimary,
      position: { bottom: -medium * 0.3, right: width * 0.04 },
    },
    {
      size: glass.ambientBlobSmall,
      color: glass.ambientMuted,
      position: { top: height * 0.12, right: -glass.ambientBlobSmall * 0.4 },
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceWarm }]}>
      <View pointerEvents="none" style={styles.wash}>
        {appearance === 'light' ? (
          <TempleWash />
        ) : (
          blobs.map((blob, index) => (
            <View
              key={index}
              style={[
                styles.blob,
                blob.position,
                { width: blob.size, height: blob.size, backgroundColor: blob.color },
              ]}
            />
          ))
        )}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  wash: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 9999 },
});
