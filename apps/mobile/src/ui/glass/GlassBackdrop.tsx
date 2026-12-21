import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '../../theme/ThemeProvider';
import type { ThemeGlass } from '../../theme/theme-palettes';

export type GlassMaterial = 'panel' | 'chrome' | 'field' | 'chip' | 'sheet';

const BLUR_INTENSITY: Record<GlassMaterial, { ios: number; android: number }> = {
  panel: { ios: 52, android: 56 },
  sheet: { ios: 60, android: 64 },
  chrome: { ios: 40, android: 44 },
  field: { ios: 28, android: 32 },
  chip: { ios: 28, android: 32 },
};

export function glassFill(material: GlassMaterial, glass: ThemeGlass): string {
  switch (material) {
    case 'chrome':
      return Platform.OS === 'ios' ? glass.chromeFill : glass.chromeFillAndroid;
    case 'field':
      return glass.fieldFill;
    case 'chip':
      return glass.chipFill;
    case 'sheet':
      return glass.sheetFill;
    default:
      return glass.panelFill;
  }
}

type GlassBackdropProps = {
  material?: GlassMaterial;
  style?: StyleProp<ViewStyle>;
};

/** Blur + translucent fill only. Compose under custom chrome (tab dock, headers). */
export function GlassBackdrop({ material = 'chrome', style }: GlassBackdropProps) {
  const { glass } = useAppTheme();
  const intensity = BLUR_INTENSITY[material][Platform.OS === 'ios' ? 'ios' : 'android'];

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <BlurView
        intensity={intensity}
        tint={glass.blurTint}
        experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: glassFill(material, glass) }]} />
    </View>
  );
}
