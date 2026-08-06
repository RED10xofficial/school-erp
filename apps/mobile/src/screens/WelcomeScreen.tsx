import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ClassSyncMark } from '../components/ClassSyncMark';
import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import { LiquidGlassSplashBase } from '../components/LiquidGlassSplashBase';
import { SplashKids } from '../components/SplashKids';

type WelcomeScreenProps = {
  onContinue: () => void;
};

/** Welcome — mockup frost slab + ClassSync + kids + Get started. */
export function WelcomeScreen({ onContinue }: WelcomeScreenProps) {
  const { t } = useTranslation();

  return (
    <LiquidGlassSplashBase size="hero" lift="cta">
      <ClassSyncMark name={t('app.name')} tagline={t('auth.mobile.welcome.title')} ring badgeSize={78} />
      <SplashKids />
      <GlassPrimaryButton
        onPress={onContinue}
        accessibilityLabel={t('auth.mobile.welcome.cta')}
        style={styles.cta}
      >
        {t('auth.mobile.welcome.cta')}
      </GlassPrimaryButton>
    </LiquidGlassSplashBase>
  );
}

const styles = StyleSheet.create({
  cta: {
    width: '100%',
    marginTop: 4,
  },
});
