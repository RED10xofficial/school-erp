import { View } from 'react-native';

import { createThemedStyles } from '../theme/createThemedStyles';
import { spacing } from '../theme/tokens';
import { SkeletonBlock, SkeletonList } from './SkeletonBlock';

/** Mirrors the home layout: greeting, child chip, snapshot list, stat strip, charts. */
export function ParentHomeSkeleton() {
  const styles = useStyles();
  return (
    <View style={styles.stack}>
      <View style={styles.group}>
        <SkeletonBlock height={18} width="34%" />
        <SkeletonBlock height={34} width="78%" />
        <SkeletonBlock height={46} width="56%" style={styles.pill} />
      </View>
      <SkeletonBlock height={132} style={styles.card} />
      <SkeletonBlock height={96} style={styles.card} />
      <SkeletonBlock height={280} style={styles.card} />
    </View>
  );
}

export function ParentCalendarSkeleton() {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <SkeletonBlock height={22} width="48%" />
      <SkeletonBlock height={320} style={styles.card} />
    </View>
  );
}

export function ParentMarksSkeleton() {
  return <SkeletonList count={4} />;
}

const useStyles = createThemedStyles(() => ({
  stack: { gap: spacing.lg },
  group: { gap: spacing.sm },
  pill: { borderRadius: 23 },
  card: { borderRadius: 18 },
}));
