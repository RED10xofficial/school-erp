import { Image, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { classSyncHeroSource } from '../assets/images';
import { colors } from '../theme/tokens';

type ClassSyncHeroImageProps = {
  /** `screen` = full window (boot/splash). `container` = fill parent (welcome hero). */
  variant?: 'screen' | 'container';
  style?: ViewStyle;
};

export function ClassSyncHeroImage({ variant = 'screen', style }: ClassSyncHeroImageProps) {
  const { width, height } = useWindowDimensions();

  if (variant === 'container') {
    return (
      <View style={[styles.root, style]}>
        <Image
          source={classSyncHeroSource}
          style={StyleSheet.absoluteFillObject}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, style]}>
      <Image
        source={classSyncHeroSource}
        style={{ width, height }}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.primary,
    overflow: 'hidden',
  },
});
