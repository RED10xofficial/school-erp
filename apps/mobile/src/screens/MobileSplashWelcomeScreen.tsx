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
      <View style={styles.hero}>
        <View style={styles.top}>
          <ClassSyncMark
            name={t('auth.mobile.wordmark')}
            tagline={t('auth.mobile.splashTagline')}
            ring
            hero
          />
        </View>
        <View style={styles.bottom}>
          <GlassPrimaryButton
            onPress={onContinue}
            accessibilityLabel={t('auth.mobile.welcome.cta')}
            style={styles.cta}
          >
            {t('auth.mobile.welcome.cta')}
          </GlassPrimaryButton>
          <SplashKids />
        </View>
      </View>
    </LiquidGlassSplashBase>
  );
}

const styles = StyleSheet.create({
  hero: {
    flex: 1,
    justifyContent: 'space-between',
  },
  top: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 12,
    minHeight: 0,
  },
  bottom: {
    flexShrink: 0,
    gap: 10,
    paddingBottom: 2,
  },
  cta: {
    width: '100%',
  },
});
