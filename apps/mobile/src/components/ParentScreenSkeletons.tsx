import { StyleSheet, View } from 'react-native';

import { SkeletonBlock, SkeletonList } from './SkeletonBlock';
import { spacing } from '../theme/tokens';

export function ParentHomeSkeleton() {
  return (
    <View style={styles.home}>
      <SkeletonBlock height={72} />
      <View style={styles.statRow}>
        <SkeletonBlock height={108} style={styles.stat} />
        <SkeletonBlock height={108} style={styles.stat} />
        <SkeletonBlock height={108} style={styles.stat} />
      </View>
      <View style={styles.row}>
        <SkeletonBlock height={148} style={styles.half} />
        <SkeletonBlock height={148} style={styles.half} />
      </View>
      <View style={styles.row}>
        <SkeletonBlock height={120} style={styles.half} />
        <SkeletonBlock height={120} style={styles.half} />
      </View>
      <SkeletonBlock height={160} />
      <SkeletonBlock height={88} />
    </View>
  );
}

export function ParentCalendarSkeleton() {
  return (
    <View style={styles.calendar}>
      <SkeletonBlock height={22} width="48%" />
      <SkeletonBlock height={320} style={styles.calendarGrid} />
    </View>
  );
}

export function ParentMarksSkeleton() {
  return <SkeletonList count={4} />;
}

const styles = StyleSheet.create({
  home: {
    gap: spacing.md,
  },
  statRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stat: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  half: {
    flex: 1,
  },
  calendar: {
    gap: spacing.md,
  },
  calendarGrid: {
    borderRadius: 20,
  },
});
