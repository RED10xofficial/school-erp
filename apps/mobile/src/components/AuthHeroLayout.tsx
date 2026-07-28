import type { ReactNode } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { classSyncHeroSource } from '../assets/images';
import { setLocale } from '../i18n';
import { colors, hill, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';
import { HillCap } from './HillCap';
import { HillHeroTitles } from './HillHeroTitles';

const HERO_RATIO = 0.38;

type AuthHeroLayoutProps = {
  /** @deprecated Prefer panelTitle as the large hero title. */
  heroTitle?: string;
  /** Large hill-hero title (same role as “Whose day?” on account switcher). */
  panelTitle: string;
  children: ReactNode;
};

export function AuthHeroLayout({ panelTitle, children }: AuthHeroLayoutProps) {
  const { i18n, t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight } = useWindowDimensions();
  const heroHeight = Math.max(200, windowHeight * HERO_RATIO);
  const topPad = insets.top + spacing.md;

  return (
    <View style={styles.root}>
      <View
        pointerEvents="none"
        style={[styles.heroArt, { width, height: heroHeight + hill.overlap }]}
      >
        <Image
          source={classSyncHeroSource}
          style={{
            position: 'absolute',
            width: width * 1.35,
            height: (heroHeight + hill.overlap) * 1.4,
            left: -width * 0.22,
            top: -heroHeight * 0.12,
          }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <Svg
          width={width}
          height={heroHeight + hill.overlap}
          style={StyleSheet.absoluteFill}
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="authHeroScrim" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000000" stopOpacity={0.15} />
              <Stop offset="0.5" stopColor="#000000" stopOpacity={0.28} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.45} />
            </LinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width={width}
            height={heroHeight + hill.overlap}
            fill="url(#authHeroScrim)"
          />
        </Svg>
      </View>

      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: topPad,
              minHeight: windowHeight - topPad,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.heroBand, { minHeight: heroHeight - topPad, width }]}>
            <View style={styles.langRow}>
              <View style={styles.langGroup} accessibilityRole="tablist">
                {(['en', 'ml'] as const).map((code) => {
                  const selected = i18n.language === code;
                  return (
                    <Pressable
                      key={code}
                      style={({ pressed }) => [
                        styles.langBtn,
                        selected ? styles.langBtnActive : null,
                        pressed && !selected ? styles.langBtnPressed : null,
                      ]}
                      onPress={() => setLocale(code)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[styles.langBtnText, selected ? styles.langBtnTextActive : null]}
                      >
                        {code.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <HillHeroTitles
              brand={t('app.name')}
              title={panelTitle}
              style={styles.heroTitles}
            />
          </View>

          <View style={[styles.sheet, { width }]}>
            <View style={styles.sheetFill} />
            <HillCap width={width} />
            <View
              style={[
                styles.sheetBody,
                {
                  paddingTop: hill.cap + spacing.lg,
                  paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.xl,
                },
              ]}
            >
              {/* ponytail: center short auth forms in the tall sheet — upgrade if a screen needs top-pinned fields */}
              <View style={styles.form}>{children}</View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.profileSheetGlass,
  },
  heroArt: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
  kav: {
    flex: 1,
  },
  scrollView: { flex: 1 },
  scroll: { flexGrow: 1 },
  heroBand: {
    justifyContent: 'space-between',
  },
  langRow: {
    alignItems: 'flex-end',
    paddingHorizontal: spacing.lg,
    zIndex: 2,
  },
  langGroup: {
    flexDirection: 'row',
    gap: spacing.sm / 2,
    padding: spacing.sm / 2,
    borderRadius: radius.lg,
    backgroundColor: colors.profileHeroScrim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.profileSheetInputBorder,
  },
  langBtn: {
    minWidth: touch.min,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  langBtnActive: { backgroundColor: colors.primaryForeground },
  langBtnPressed: { opacity: 0.85 },
  langBtnText: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
    opacity: 0.88,
  },
  langBtnTextActive: { color: colors.profileSheet, opacity: 1 },
  heroTitles: {
    paddingBottom: hill.overlap + spacing.md,
  },
  sheet: {
    flexGrow: 1,
    marginTop: -hill.overlap,
    position: 'relative',
  },
  sheetFill: {
    ...StyleSheet.absoluteFillObject,
    top: hill.cap - 1,
    backgroundColor: colors.profileSheetGlass,
  },
  sheetBody: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  form: {
    gap: spacing.md,
    // Shift slightly below true center so empty sheet space sits above the fields.
    marginTop: spacing.xl,
  },
});
