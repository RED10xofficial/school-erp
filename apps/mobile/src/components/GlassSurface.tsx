import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { glass, radius as radiusTokens, colors } from '../theme/tokens';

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

function fillForVariant(variant: GlassSurfaceVariant) {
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

function blurIntensityForVariant(variant: GlassSurfaceVariant) {
  if (Platform.OS === 'ios') {
    if (variant === 'panel') return 52;
    return variant === 'field' || variant === 'chip' ? 28 : glass.blurIntensity;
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
  const intensity = blurIntensityForVariant(variant);
  const fill = fillForVariant(variant);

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
          <View pointerEvents="none" style={[styles.specularBand, { borderTopLeftRadius: borderRadius, borderTopRightRadius: borderRadius }]} />
          <View pointerEvents="none" style={styles.liquidSheen} />
        </>
      ) : null}
      {variant === 'panel' ? (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.rimTop,
              { borderTopLeftRadius: borderRadius, borderTopRightRadius: borderRadius },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.rimLeft,
              { borderTopLeftRadius: borderRadius, borderBottomLeftRadius: borderRadius },
            ]}
          />
        </>
      ) : null}
      <View
        pointerEvents="none"
        style={[
          variant === 'field' ? styles.fieldBorder : styles.hairlineBorder,
          { borderRadius },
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
  const intensity = blurIntensityForVariant(variant);
  const fill = fillForVariant(variant);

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
    backgroundColor: glass.chromeShine,
    opacity: 0.65,
  },
  liquidSheen: {
    position: 'absolute',
    top: 0,
    left: '8%',
    right: '8%',
    height: '38%',
    backgroundColor: glass.liquidSpecular,
    borderBottomLeftRadius: 9999,
    borderBottomRightRadius: 9999,
  },
  rimTop: {
    position: 'absolute',
    top: 0,
    left: 8,
    right: 8,
    height: 3,
    backgroundColor: glass.chromeShine,
  },
  rimLeft: {
    position: 'absolute',
    top: 12,
    bottom: 18,
    left: 0,
    width: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  hairlineBorder: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2,
    borderColor: glass.edgeBorder,
  },
  fieldBorder: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
  },
});
