import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius } from '../../theme/tokens';
import { GlassBackdrop, type GlassMaterial } from './GlassBackdrop';

export type GlassElevation = 'flat' | 'raised' | 'floating';

export type GlassSurfaceProps = Pick<
  ViewProps,
  'accessibilityRole' | 'accessibilityLiveRegion' | 'accessibilityLabel' | 'testID'
> & {
  children?: ReactNode;
  material?: GlassMaterial;
  /** Defaults to `raised` for panels and sheets, `flat` for inline chrome, fields and chips. */
  elevation?: GlassElevation;
  borderRadius?: number;
  /** Layout and padding for the surface itself. */
  style?: StyleProp<ViewStyle>;
  /** Optional wrapper around children (e.g. a flex row inside a padded card). */
  contentStyle?: StyleProp<ViewStyle>;
};

const RAISED_MATERIALS: ReadonlySet<GlassMaterial> = new Set(['panel', 'sheet']);

/**
 * Frosted surface: blur, translucent fill, specular rim and sheen.
 * The glass is an absolutely-positioned clipped layer, so the outer view keeps its
 * shadow and callers' padding applies to content, not to the blur.
 */
export function GlassSurface({
  children,
  material = 'panel',
  elevation = RAISED_MATERIALS.has(material) ? 'raised' : 'flat',
  borderRadius = radius.glass,
  style,
  contentStyle,
  ...a11y
}: GlassSurfaceProps) {
  const styles = useStyles();
  const specular = material !== 'field';
  const rounded = { borderRadius, borderCurve: 'continuous' as const };

  return (
    <View style={[rounded, styles[elevation], style]} {...a11y}>
      <View pointerEvents="none" style={[styles.glass, rounded]}>
        <GlassBackdrop material={material} />
        {specular ? <View style={styles.sheen} /> : null}
        {specular ? <View style={styles.rimTop} /> : null}
        <View style={[styles.border, rounded, material === 'field' ? styles.fieldBorder : null]} />
      </View>
      {contentStyle ? <View style={contentStyle}>{children}</View> : children}
    </View>
  );
}

const useStyles = createThemedStyles(({ glass, colors }) => ({
  glass: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  flat: {},
  raised: Platform.select<ViewStyle>({
    ios: { shadowColor: glass.shadow, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 14 },
    default: { elevation: 3 },
  }),
  floating: Platform.select<ViewStyle>({
    ios: { shadowColor: glass.shadow, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.55, shadowRadius: 24 },
    default: { elevation: 10 },
  }),
  sheen: {
    position: 'absolute',
    top: 0,
    left: '8%',
    right: '8%',
    height: '38%',
    backgroundColor: glass.liquidSpecular,
    borderBottomLeftRadius: radius.full,
    borderBottomRightRadius: radius.full,
  },
  rimTop: {
    position: 'absolute',
    top: 0,
    left: radius.glass / 2,
    right: radius.glass / 2,
    height: 1.5,
    backgroundColor: glass.chromeShine,
  },
  border: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
    borderColor: glass.edgeBorder,
  },
  fieldBorder: { borderColor: colors.fieldBorder },
}));
