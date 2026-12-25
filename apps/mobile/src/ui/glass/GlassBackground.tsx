import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '../../theme/ThemeProvider';
import { TempleWash } from './TempleWash';

/** What the glass refracts: the temple wash, in its day or night version. */
export function GlassBackground({ children }: { children?: ReactNode }) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceWarm }]}>
      <View pointerEvents="none" style={styles.wash}>
        <TempleWash />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  wash: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
