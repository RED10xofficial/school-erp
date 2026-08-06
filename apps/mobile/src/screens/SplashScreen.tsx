import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ClassSyncMark } from '../components/ClassSyncMark';
import { LiquidGlassSplashBase } from '../components/LiquidGlassSplashBase';
import { SplashKids } from '../components/SplashKids';
import { colors } from '../theme/tokens';

type SplashScreenProps = {
  onFinish: () => void;
};

/** Splash — same hero slab as welcome, no CTA. */
export function SplashScreen({ onFinish }: SplashScreenProps) {
  const { t } = useTranslation();
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const timer = setTimeout(() => onFinishRef.current(), 2200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <LiquidGlassSplashBase size="hero">
      <ClassSyncMark name={t('app.name')} tagline={t('auth.mobile.splashTagline')} ring badgeSize={78} />
      <SplashKids />
      <ActivityIndicator style={styles.loader} size="small" color={colors.primaryBrand} />
    </LiquidGlassSplashBase>
  );
}

const styles = StyleSheet.create({
  loader: {
    marginTop: 4,
    opacity: 0.35,
  },
});
