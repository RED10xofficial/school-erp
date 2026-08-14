import type { ReactNode } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { liquidGlassSplashBaseSource, loginDeskWashSource } from '../assets/images';
import { colors, glass, radius, spacing } from '../theme/tokens';
import { GlassSurface } from './GlassSurface';
import { LanguageSwitcher } from './LanguageSwitcher';

type LiquidGlassSplashBaseProps = {
  children: ReactNode;
  lift?: 'default' | 'cta' | 'form';
  showLanguageSwitcher?: boolean;
  art?: 'splash' | 'form' | 'child';
  /** `hero` = ~90% screen frost slab (splash / welcome). */
  size?: 'hug' | 'hero';
};

/** Photo atmosphere + one live glass panel. Mockups are never the background. */
export function LiquidGlassSplashBase({
  children,
  lift = 'default',
  showLanguageSwitcher = false,
  art = 'splash',
  size = 'hug',
}: LiquidGlassSplashBaseProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const source = art === 'splash' ? liquidGlassSplashBaseSource : loginDeskWashSource;
  const hero = size === 'hero';

  const panel = (
    <View style={[styles.panelDrop, hero && styles.panelShadowHero]}>
      <View style={[styles.panelGlow, hero && styles.panelGlowHero]}>
        {hero ? (
          <>
            <View
              pointerEvents="none"
              style={[styles.glowHaloOuter, { borderRadius: radius.authPanel }]}
            />
            <View
              pointerEvents="none"
              style={[styles.glowHalo, { borderRadius: radius.authPanel }]}
            />
          </>
        ) : (
          <View
            pointerEvents="none"
            style={[styles.glowHalo, { borderRadius: radius.authPanel }]}
          />
        )}
        <GlassSurface
          variant="panel"
          borderRadius={radius.authPanel}
          liquid={false}
          tinted={false}
          style={[styles.panel, hero && styles.panelHero]}
          contentStyle={hero ? styles.panelContentHero : undefined}
        >
          <View style={[styles.panelInner, hero && styles.panelInnerHero]}>{children}</View>
        </GlassSurface>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <Image
        source={source}
        style={{ width, height, ...styles.hero }}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      {showLanguageSwitcher ? (
        <View style={[styles.langRow, { top: insets.top + spacing.sm, right: spacing.md }]}>
          <LanguageSwitcher />
        </View>
      ) : null}
      <View
        style={[
          styles.stage,
          hero ? styles.stageHero : null,
          {
            paddingTop: insets.top + (hero ? 12 : showLanguageSwitcher ? spacing.xl : spacing.lg),
            paddingBottom: insets.bottom + (hero ? 12 : spacing.lg),
          },
        ]}
      >
        {lift === 'form' ? (
          <KeyboardAvoidingView
            style={styles.kav}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {panel}
            </ScrollView>
          </KeyboardAvoidingView>
        ) : (
          panel
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.surfaceWarm,
    overflow: 'hidden',
  },
  hero: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  langRow: {
    position: 'absolute',
    zIndex: 2,
  },
  stage: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  stageHero: {
    paddingHorizontal: 14,
    justifyContent: 'flex-start',
  },
  kav: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  panelDrop: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 400,
    ...Platform.select({
      ios: {
        shadowColor: '#143833',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.22,
        shadowRadius: 28,
      },
      android: { elevation: 10 },
    }),
  },
  panelGlow: {
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: '#FFFFFF',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.55,
        shadowRadius: 22,
      },
    }),
  },
  panelGlowHero: {
    flex: 1,
    ...Platform.select({
      ios: {
        shadowOpacity: 0.72,
        shadowRadius: 26,
      },
    }),
  },
  glowHaloOuter: {
    ...StyleSheet.absoluteFillObject,
    margin: -5,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.38)',
  },
  glowHalo: {
    ...StyleSheet.absoluteFillObject,
    margin: -1,
    borderWidth: 1.5,
    borderColor: glass.rimGlow,
  },
  panelShadowHero: {
    flex: 1,
    maxWidth: undefined,
    alignSelf: 'stretch',
  },
  panel: {
    width: '100%',
  },
  panelHero: {
    flex: 1,
  },
  panelContentHero: {
    flex: 1,
  },
  panelInner: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    gap: 14,
    alignItems: 'stretch',
  },
  panelInnerHero: {
    flex: 1,
    paddingHorizontal: 26,
    paddingTop: 32,
    paddingBottom: 16,
    justifyContent: 'flex-start',
    gap: 6,
  },
});
