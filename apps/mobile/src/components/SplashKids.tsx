import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';

import { splashBoySource, splashGirlSource, splashSchoolSource } from '../assets/images';

/** Boy + school + girl — three transparent PNGs, bottom of frost slab. */
export function SplashKids() {
  const { height } = useWindowDimensions();
  const kidH = Math.round(height * 0.30);
  const schoolH = Math.round(kidH * 0.78);

  return (
    <View style={styles.scene} accessibilityElementsHidden>
      <View style={styles.side}>
        <Image
          source={splashBoySource}
          style={[styles.kid, { height: kidH }]}
          resizeMode="contain"
        />
      </View>
      <View style={styles.center}>
        <Image
          source={splashSchoolSource}
          style={[styles.school, { height: schoolH }]}
          resizeMode="contain"
        />
      </View>
      <View style={styles.side}>
        <Image
          source={splashGirlSource}
          style={[styles.kid, { height: kidH }]}
          resizeMode="contain"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexGrow: 1,
    flexShrink: 0,
    minHeight: 140,
    paddingBottom: 4,
    gap: 0,
  },
  side: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  center: {
    flex: 1.15,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 8,
  },
  kid: {
    width: '100%',
    maxWidth: 175,
  },
  school: {
    width: '100%',
    maxWidth: 210,
  },
});
