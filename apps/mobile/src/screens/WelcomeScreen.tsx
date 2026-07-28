import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { HillCap } from '../components/HillCap';
import { HillHeroTitles } from '../components/HillHeroTitles';
import { classSyncHeroSource } from '../assets/images';
import { colors, hill, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

const HERO_RATIO = 0.56;

type WelcomeScreenProps = {
  onContinue: () => void;
};

export function WelcomeScreen({ onContinue }: WelcomeScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight } = useWindowDimensions();
  const heroHeight = Math.max(280, windowHeight * HERO_RATIO);
  const sheetTop = heroHeight - hill.overlap;

  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
        <Image
          source={classSyncHeroSource}
          style={{
            position: 'absolute',
            width: width * 1.35,
            height: windowHeight * 1.2,
            left: -width * 0.22,
            top: -windowHeight * 0.06,
          }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <Svg width={width} height={windowHeight} style={StyleSheet.absoluteFill} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="welcomeScrim" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000000" stopOpacity={0.15} />
              <Stop offset="0.5" stopColor="#000000" stopOpacity={0.28} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.45} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={width} height={windowHeight} fill="url(#welcomeScrim)" />
        </Svg>
      </View>

      <View style={[styles.sheetPinned, { top: sheetTop }]} pointerEvents="none">
        <View style={styles.sheetFill} />
        <HillCap width={width} />
      </View>

      <View style={[styles.hero, { height: heroHeight, paddingTop: insets.top + spacing.lg }]}>
        <HillHeroTitles
          brand={t('app.name')}
          title={t('auth.mobile.welcome.title')}
          style={styles.heroTitles}
        />
      </View>

      <View
        style={[
          styles.panel,
          {
            paddingTop: hill.cap + spacing.md,
            paddingBottom: insets.bottom + spacing.xl,
          },
        ]}
      >
        <Text style={styles.subtitle}>{t('auth.mobile.welcome.subtitle')}</Text>
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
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
  root: { flex: 1, backgroundColor: colors.profileSheet },
  sheetPinned: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
    overflow: 'hidden',
  },
  sheetFill: {
    ...StyleSheet.absoluteFillObject,
    top: hill.cap - 1,
    backgroundColor: colors.profileSheetGlass,
  },
  hero: { zIndex: 2 },
  heroTitles: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingBottom: hill.overlap + spacing.md,
  },
  panel: {
    zIndex: 2,
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
    alignItems: 'center',
  },
  subtitle: {
    fontSize: typeScale.input,
    lineHeight: 24,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
  button: {
    width: '100%',
    minHeight: touch.comfort,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.9 },
  buttonText: {
    fontSize: typeScale.button,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
  },
});
