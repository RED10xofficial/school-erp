import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

/** Runs 0 to 1 once on mount so charts fill in; jumps straight to 1 under Reduce Motion. */
export function useGrowIn(duration = 800) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let mounted = true;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.cubic),
      // Drives ring stroke and percentage offsets, which the native driver cannot.
      useNativeDriver: false,
      isInteraction: false,
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((reduced) => {
        if (!mounted) return;
        if (reduced) progress.setValue(1);
        else animation.start();
      });
    return () => {
      mounted = false;
      animation.stop();
    };
  }, [duration, progress]);

  return progress;
}
