import { useEffect, useRef } from 'react';
import { Animated, View, type StyleProp, type ViewStyle } from 'react-native';

import { createThemedStyles } from '../theme/createThemedStyles';
import { radius, spacing } from '../theme/tokens';
import { GlassCard } from './glass/GlassCard';

type SkeletonBlockProps = {
  width?: number | `${number}%`;
  height: number;
  style?: StyleProp<ViewStyle>;
};

/** Pulsing placeholder block for first-load skeletons. */
export function SkeletonBlock({ width = '100%', height, style }: SkeletonBlockProps) {
  const styles = useStyles();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return <Animated.View style={[styles.block, { width, height, opacity: pulse }, style]} />;
}

export function SkeletonCard({ lines = 2 }: { lines?: number }) {
  const styles = useStyles();
  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      <SkeletonBlock height={16} width="62%" />
      {Array.from({ length: lines }, (_, i) => (
        <SkeletonBlock key={i} height={12} width={i === lines - 1 ? '88%' : '100%'} />
      ))}
    </GlassCard>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.list}>
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} lines={i === 0 ? 3 : 2} />
      ))}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  block: { borderRadius: radius.md, backgroundColor: colors.border },
  card: { gap: spacing.sm },
  list: { gap: spacing.md },
}));
