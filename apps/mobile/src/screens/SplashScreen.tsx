import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../theme/tokens';
import { fonts } from '../theme/typography';

type SplashScreenProps = {
  onFinish: () => void;
};

export function SplashScreen({ onFinish }: SplashScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const timer = setTimeout(onFinish, 1800);
    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.center}>
        <Text style={styles.logo}>{t('app.name')}</Text>
        <Text style={styles.tagline}>{t('auth.mobile.splashTagline')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  center: { alignItems: 'center', gap: spacing.sm },
  logo: {
    fontSize: 36,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.primaryForeground,
    opacity: 0.85,
    textAlign: 'center',
  },
});
