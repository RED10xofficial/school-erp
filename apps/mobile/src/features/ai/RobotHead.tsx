import { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { Asset } from 'expo-asset';

import { robotSheets } from '../../assets/images';

export type RobotMood = keyof typeof robotSheets;

const COLUMNS = 10;
const FRAMES = 60;
const LOOP_MS = 4000;

/**
 * The sheet's copy on the phone. The sheets are too big for the image memory cache, so without
 * this a development build fetches them again on every mount, and shows nothing if that fails.
 */
function sheetSource(mood: RobotMood): ImageSourcePropType {
  const { localUri } = Asset.fromModule(robotSheets[mood]);
  return localUri?.startsWith('file:') ? { uri: localUri } : robotSheets[mood];
}

let saved: Promise<unknown> | null = null;

/** Saves every mood on first use; one that fails is still loaded the usual way. */
function saveSheets() {
  saved ??= Promise.allSettled(
    Object.values(robotSheets).map((sheet) => Asset.fromModule(sheet).downloadAsync())
  );
}

/** Holds each frame still, then jumps to the next: the sheet must never be seen sliding. */
function frameSteps(offset: (frame: number) => number) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let frame = 0; frame < FRAMES; frame += 1) {
    inputRange.push(frame / FRAMES, (frame + 1) / FRAMES - 0.00001);
    outputRange.push(offset(frame), offset(frame));
  }
  return { inputRange, outputRange };
}

/** Animated AI helper robot. Decorative: the control or text beside it carries the meaning. */
export function RobotHead({ mood = 'idle', size }: { mood?: RobotMood; size: number }) {
  const [progress] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState(true);
  // Fixed per mood, so a sheet that finishes saving never swaps under a visible robot.
  const source = useMemo(() => sheetSource(mood), [mood]);

  useEffect(saveSheets, []);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => mounted && setStill(reduced))
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    progress.setValue(0);
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: LOOP_MS,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [mood, progress, still]);

  const translateX = progress.interpolate(frameSteps((frame) => -(frame % COLUMNS) * size));
  const translateY = progress.interpolate(
    frameSteps((frame) => -Math.floor(frame / COLUMNS) * size)
  );

  return (
    <View
      style={[styles.window, { width: size, height: size }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.Image
        source={source}
        fadeDuration={0}
        style={{
          width: size * COLUMNS,
          height: size * (FRAMES / COLUMNS),
          transform: [{ translateX }, { translateY }],
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ window: { overflow: 'hidden' } });
