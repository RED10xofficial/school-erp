import { AccessibilityInfo, Platform, type ViewStyle } from 'react-native';

import { glass } from './tokens';

let reduceMotionEnabled = false;
let haptics: typeof import('expo-haptics') | null = null;

void AccessibilityInfo.isReduceMotionEnabled()
  .then((v) => {
    reduceMotionEnabled = v;
  })
  .catch(() => {});

try {
  const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
    reduceMotionEnabled = enabled;
  });
  // RN returns { remove } or a bare function depending on version
  void sub;
} catch {
  // ponytail: older Expo Go — ignore
}

async function loadHaptics() {
  if (haptics || Platform.OS === 'web') return haptics;
  try {
    haptics = await import('expo-haptics');
  } catch {
    haptics = null;
  }
  return haptics;
}

export async function tactileImpact(style: 'light' | 'medium' = 'light') {
  if (Platform.OS === 'web') return;
  try {
    const H = await loadHaptics();
    if (!H) return;
    await H.impactAsync(
      style === 'medium' ? H.ImpactFeedbackStyle.Medium : H.ImpactFeedbackStyle.Light,
    );
  } catch {
    // ponytail: haptics optional on simulators / unsupported devices
  }
}

export async function tactileSelection() {
  if (Platform.OS === 'web') return;
  try {
    const H = await loadHaptics();
    if (!H) return;
    await H.selectionAsync();
  } catch {
    /* haptics unavailable */
  }
}

export async function tactileSuccess() {
  if (Platform.OS === 'web') return;
  try {
    const H = await loadHaptics();
    if (!H) return;
    await H.notificationAsync(H.NotificationFeedbackType.Success);
  } catch {
    /* haptics unavailable */
  }
}

/** Scale + opacity press feedback; skipped when Reduce Motion is on. */
export function tactilePressStyle(pressed: boolean): ViewStyle | null {
  if (!pressed || reduceMotionEnabled) return null;
  return {
    transform: [{ scale: glass.pressScale }],
    opacity: glass.pressOpacity,
  };
}

export function tactileOpacityStyle(pressed: boolean): ViewStyle | null {
  if (!pressed || reduceMotionEnabled) return null;
  return { opacity: glass.pressOpacity };
}
