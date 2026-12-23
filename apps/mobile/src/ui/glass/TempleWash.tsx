import { Image, StyleSheet, useWindowDimensions } from 'react-native';

import { templeWashSource } from '../../assets/images';

/** Height / width of the wash artwork. */
const ART_RATIO = 2.3;

/**
 * Misty Kerala temple scene behind every light screen. Pinned to the top at full width so the
 * temple keeps its place beside the header on any screen shape.
 */
export function TempleWash() {
  const { width, height } = useWindowDimensions();
  return (
    <Image
      source={templeWashSource}
      style={[styles.art, { width, height: Math.max(height, width * ART_RATIO) }]}
      resizeMode="cover"
      fadeDuration={0}
      accessible={false}
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 0, left: 0 },
});
