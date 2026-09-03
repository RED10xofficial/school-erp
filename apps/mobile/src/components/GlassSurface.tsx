import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { useAppTheme } from '../theme/ThemeProvider';
import type { ThemeGlass } from '../theme/theme-palettes';
import { radius as radiusTokens } from '../theme/tokens';

export type GlassSurfaceVariant = 'panel' | 'chrome' | 'field' | 'chip';

type GlassSurfaceProps = Pick<ViewProps, 'accessibilityRole' | 'accessibilityLiveRegion' | 'accessibilityLabel'> & {
  children?: ReactNode;
  variant?: GlassSurfaceVariant;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  /** Extra top specular band (liquid glass). */
  liquid?: boolean;
  tinted?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
};

function fillForVariant(variant: GlassSurfaceVariant, glass: ThemeGlass) {
  switch (variant) {
    case 'chrome':
      return Platform.OS === 'ios' ? glass.chromeFill : glass.chromeFillAndroid;
    case 'field':
      return glass.fieldFill;
    case 'chip':
      return glass.chipFill;
    default:
      return glass.panelFill;
  }
}

function blurIntensityForVariant(variant: GlassSurfaceVariant, baseIntensity: number) {
  if (Platform.OS === 'ios') {
    if (variant === 'panel') return 52;
    return variant === 'field' || variant === 'chip' ? 28 : baseIntensity;
  }
  if (variant === 'panel') return 48;
  return variant === 'field' || variant === 'chip' ? 24 : 36;
}

/** Shared frosted stack — panel, chrome, inset fields (mobile-only). */
export function GlassSurface({
  children,
  variant = 'panel',
  borderRadius = radiusTokens.xl,
  style,
  liquid = variant === 'panel',
  tinted = variant === 'panel',
  contentStyle,
  accessibilityRole,
  accessibilityLiveRegion,
  accessibilityLabel,
}: GlassSurfaceProps) {
  const { colors, glass } = useAppTheme();
  const intensity = blurIntensityForVariant(variant, glass.blurIntensity);
  const fill = fillForVariant(variant, glass);
  const edgeBorder = glass.edgeBorder ?? 'rgba(255, 255, 255, 0.92)';

  return (
    <View
      style={[styles.wrap, { borderRadius }, style]}
      accessibilityRole={accessibilityRole}
      accessibilityLiveRegion={accessibilityLiveRegion}
      accessibilityLabel={accessibilityLabel}
    >
      {Platform.OS === 'ios' ? (
        <BlurView
          intensity={intensity}
          tint={glass.blurTint}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <BlurView
          intensity={intensity + 8}
          tint={glass.blurTint}
          experimentalBlurMethod="dimezisBlurView"
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
      )}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
      {tinted ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glass.tint }]} />
      ) : null}
      {liquid ? (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.specularBand,
              {
                borderTopLeftRadius: borderRadius,
                borderTopRightRadius: borderRadius,
                backgroundColor: glass.chromeShine,
              },
            ]}
          />
          <View
            pointerEvents="none"
            style={[styles.liquidSheen, { backgroundColor: glass.liquidSpecular }]}
          />
        </>
      ) : null}
      {variant === 'panel' ? (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.rimTop,
              {
                borderTopLeftRadius: borderRadius,
                borderTopRightRadius: borderRadius,
                backgroundColor: glass.chromeShine,
              },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.rimLeft,
              {
                borderTopLeftRadius: borderRadius,
                borderBottomLeftRadius: borderRadius,
              },
            ]}
          />
        </>
      ) : null}
      <View
        pointerEvents="none"
        style={[
          styles.borderBase,
          { borderRadius },
          variant === 'field'
            ? { borderWidth: 1, borderColor: colors.fieldBorder }
            : { borderWidth: 2, borderColor: edgeBorder },
        ]}
      />
      {children ? (
        <View style={[styles.content, contentStyle, styles.contentAboveChrome]}>{children}</View>
      ) : null}
    </View>
  );
}

/** Blur layers only — for custom chrome (tab dock SVG mask, etc.). */
export function GlassBackdrop({
  variant = 'chrome',
  style,
}: {
  variant?: GlassSurfaceVariant;
  style?: StyleProp<ViewStyle>;
}) {
  const { glass } = useAppTheme();
  const intensity = blurIntensityForVariant(variant, glass.blurIntensity);
  const fill = fillForVariant(variant, glass);

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {Platform.OS === 'ios' ? (
        <BlurView intensity={intensity} tint={glass.blurTint} style={StyleSheet.absoluteFill} />
      ) : (
        <BlurView
          intensity={intensity + 8}
          tint={glass.blurTint}
          experimentalBlurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    position: 'relative',
  },
  content: {
    position: 'relative',
    alignSelf: 'stretch',
    width: '100%',
  },
  contentAboveChrome: {
    zIndex: 2,
  },
  specularBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.65,
  },
  liquidSheen: {
    position: 'absolute',
    top: 0,
    left: '8%',
    right: '8%',
    height: '38%',
    borderBottomLeftRadius: 9999,
    borderBottomRightRadius: 9999,
  },
  rimTop: {
    position: 'absolute',
    top: 0,
    left: 8,
    right: 8,
    height: 3,
  },
  rimLeft: {
    position: 'absolute',
    top: 12,
    bottom: 18,
    left: 0,
    width: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  borderBase: {
    ...StyleSheet.absoluteFillObject,
  },
});
