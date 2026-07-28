import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClassSyncHeroImage } from '../components/ClassSyncHeroImage';

type SplashScreenProps = {
  onFinish: () => void;
};

/** Branded in-app splash — native splash uses `assets/splash.png` (dev build / standalone). */
export function SplashScreen({ onFinish }: SplashScreenProps) {
  const insets = useSafeAreaInsets();
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const timer = setTimeout(() => onFinishRef.current(), 2000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <ClassSyncHeroImage />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
