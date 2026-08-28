import { StyleSheet, View } from 'react-native';

import { SkeletonBlock, SkeletonList } from './SkeletonBlock';
import { spacing } from '../theme/tokens';

export function ParentHomeSkeleton() {
  return (
    <View style={styles.home}>
      <SkeletonBlock height={120} style={styles.hero} />
      <SkeletonBlock height={140} />
      <View style={styles.row}>
        <SkeletonBlock height={88} style={styles.half} />
        <SkeletonBlock height={88} style={styles.half} />
      </View>
      <SkeletonList count={2} />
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
  hero: {
    borderRadius: 24,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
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
