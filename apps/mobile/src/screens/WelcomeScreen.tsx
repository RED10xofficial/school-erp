import { Pressable, StyleSheet, Text, View, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing, touch } from '../theme/tokens';
import { fonts } from '../theme/typography';
import WelcomeIllustration from '../assets/welcome-illustration.png';

type WelcomeScreenProps = {
  onContinue: () => void;
};

export function WelcomeScreen({ onContinue }: WelcomeScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <View style={[styles.hero, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.illustrationWrap}>
          <View style={styles.imageCard}>
            <Image 
              source={WelcomeIllustration} 
              style={styles.image}
              resizeMode="cover"
            />
          </View>
        </View>
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text style={styles.brand}>{t('app.name')}</Text>
        <Text style={styles.title}>{t('auth.mobile.welcome.title')}</Text>
        <Text style={styles.subtitle}>{t('auth.mobile.welcome.subtitle')}</Text>

        <Pressable
          style={styles.button}
          onPress={onContinue}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{t('auth.mobile.welcome.cta')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primary },
  hero: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
  },
  illustrationWrap: { 
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  imageCard: {
    width: 280,
    height: 280,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.authPanel,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.15)',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  panel: {
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: radius.authPanel,
    borderTopRightRadius: radius.authPanel,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.md,
    alignItems: 'center',
  },
  brand: {
    fontSize: 28,
    fontFamily: fonts.semibold,
    color: colors.primary,
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 22,
    lineHeight: 30,
    fontFamily: fonts.semibold,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 24,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
  button: {
    marginTop: spacing.sm,
    width: '100%',
    minHeight: touch.comfort,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
  },
});
