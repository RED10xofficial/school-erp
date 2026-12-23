import type { ReactNode } from 'react';
import { Animated, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { DashboardChartPoint } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { fonts } from '../../theme/typography';
import { dashboardTones } from './dashboard-theme';
import { useGrowIn } from './useGrowIn';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const clampPercent = (value: number) => Math.min(100, Math.max(0, value));

type ProgressRingProps = {
  /** 0–100, or null to show the empty track. */
  percent: number | null;
  size: number;
  strokeWidth: number;
  color: string;
  track: string;
  children: ReactNode;
};

export function ProgressRing({
  percent,
  size,
  strokeWidth,
  color,
  track,
  children,
}: ProgressRingProps) {
  const progress = useGrowIn();
  const r = (size - strokeWidth) / 2;
  const length = 2 * Math.PI * r;
  const ring = { cx: size / 2, cy: size / 2, r, fill: 'none', strokeWidth };

  return (
    <View style={[ringBox, { width: size, height: size }]}>
      <Svg width={size} height={size} style={ringArt} accessibilityElementsHidden>
        <Circle {...ring} stroke={track} />
        {percent ? (
          <AnimatedCircle
            {...ring}
            stroke={color}
            strokeLinecap="round"
            strokeDasharray={[length, length]}
            strokeDashoffset={progress.interpolate({
              inputRange: [0, 1],
              outputRange: [length, length * (1 - clampPercent(percent) / 100)],
            })}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

const ringBox = { alignItems: 'center', justifyContent: 'center' } as const;
const ringArt = { position: 'absolute' } as const;

/** One row per subject: full name, score, and a bar out of 100. */
export function SubjectBars({ data }: { data: DashboardChartPoint[] }) {
  const styles = useStyles();
  const progress = useGrowIn();
  return (
    <View style={styles.bars}>
      {data.map((subject, index) => (
        <View key={`${subject.label}-${index}`} style={styles.barRow}>
          <View style={styles.barHead}>
            <Text style={styles.barLabel} numberOfLines={1}>
              {subject.label}
            </Text>
            <Text style={styles.barValue}>{`${subject.value}%`}</Text>
          </View>
          <View style={styles.barTrack}>
            <Animated.View
              style={[
                styles.barFill,
                {
                  width: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', `${clampPercent(subject.value)}%`],
                  }),
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Recent tests as columns out of 100. The API sends newest first, so the first one leads. */
export function TestColumns({ data }: { data: DashboardChartPoint[] }) {
  const styles = useStyles();
  const progress = useGrowIn();
  return (
    <View style={styles.columns}>
      {data.map((test, index) => (
        <View key={`${test.label}-${index}`} style={styles.column}>
          <Text style={styles.columnValue} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {test.value}
          </Text>
          <View style={styles.columnTrack}>
            <Animated.View
              style={[
                styles.columnFill,
                index > 0 && styles.columnOlder,
                {
                  height: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', `${clampPercent(test.value)}%`],
                  }),
                },
              ]}
            />
          </View>
          <Text style={styles.columnLabel} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {test.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = createThemedStyles((theme) => {
  const tones = dashboardTones(theme);
  return {
    bars: { gap: 14 },
    barRow: { gap: 7 },
    barHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    barLabel: { flex: 1, fontSize: 15, fontFamily: fonts.regular, color: tones.ink },
    barValue: {
      fontSize: 15,
      fontFamily: fonts.semibold,
      color: tones.ink,
      fontVariant: ['tabular-nums'],
    },
    barTrack: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: tones.track },
    barFill: { height: 8, borderRadius: 4, backgroundColor: tones.accent },
    columns: { flex: 1, flexDirection: 'row', gap: 10 },
    column: { flex: 1, alignItems: 'center', gap: 5 },
    columnValue: {
      fontSize: 15,
      fontFamily: fonts.semibold,
      color: tones.ink,
      fontVariant: ['tabular-nums'],
    },
    columnTrack: {
      width: '100%',
      maxWidth: 34,
      height: 72,
      borderRadius: 8,
      overflow: 'hidden',
      justifyContent: 'flex-end',
      backgroundColor: tones.track,
    },
    columnFill: { borderRadius: 8, backgroundColor: tones.accent },
    columnOlder: { opacity: 0.55 },
    columnLabel: { fontSize: 12, fontFamily: fonts.regular, color: tones.inkSoft },
  };
});
