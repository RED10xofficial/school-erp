import { Image, StyleSheet, View } from 'react-native';

import { splashKidsSource } from '../assets/images';

/** Cartoon students — full heads, fills mid-slab. */
export function SplashKids() {
  return (
    <View style={styles.wrap} accessibilityElementsHidden>
      <Image source={splashKidsSource} style={styles.art} resizeMode="contain" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    flexShrink: 0,
    minHeight: 260,
    backgroundColor: 'transparent',
  },
  art: {
    width: '100%',
    height: 280,
    backgroundColor: 'transparent',
  },
});
