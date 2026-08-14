import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ClassSyncMark } from '../components/ClassSyncMark';
import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import { LiquidGlassSplashBase } from '../components/LiquidGlassSplashBase';
import { SplashKids } from '../components/SplashKids';

type MobileSplashWelcomeScreenProps = {
  onContinue: () => void;
  style?: StyleProp<ViewStyle>;
};

export type SplashWelcomeScreenProps = MobileSplashWelcomeScreenProps;

/** Pixel-matched frost slab — classsync + tagline + Get started + mock kids. */
export function MobileSplashWelcomeScreen({ onContinue }: MobileSplashWelcomeScreenProps) {
  const { t } = useTranslation();

  return (
    <LiquidGlassSplashBase size="hero">
      <View style={styles.brand}>
        <ClassSyncMark
          name={t('auth.mobile.wordmark')}
          tagline={t('auth.mobile.splashTagline')}
          ring
          hero
        />
      </View>
      <GlassPrimaryButton
        onPress={onContinue}
        accessibilityLabel={t('auth.mobile.welcome.cta')}
        style={styles.cta}
      >
        {t('auth.mobile.welcome.cta')}
      </GlassPrimaryButton>
      <SplashKids />
    </LiquidGlassSplashBase>
  );
}

const styles = StyleSheet.create({
  brand: {
    marginTop: 4,
  },
  cta: {
    width: '100%',
    marginTop: 14,
    marginBottom: 8,
  },
});
