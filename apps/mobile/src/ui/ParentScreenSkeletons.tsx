import { View } from 'react-native';

import { createThemedStyles } from '../theme/createThemedStyles';
import { spacing } from '../theme/tokens';
import { SkeletonBlock, SkeletonList } from './SkeletonBlock';

/** Mirrors the home board: brand line, report card, shortcuts, subjects, news. */
export function ParentHomeSkeleton() {
  const styles = useStyles();
  return (
    <View style={styles.board}>
      <SkeletonBlock height={40} width="50%" style={styles.pill} />
      <SkeletonBlock height={236} style={styles.card} />
      <View style={styles.row}>
        <SkeletonBlock height={56} width={56} style={styles.round} />
        <SkeletonBlock height={56} width={56} style={styles.round} />
        <SkeletonBlock height={56} width={56} style={styles.round} />
      </View>
      <SkeletonBlock height={210} style={styles.card} />
      <SkeletonBlock height={150} style={styles.card} />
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
  board: { gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 12 },
  round: { borderRadius: 28 },
  group: { gap: spacing.sm },
  pill: { borderRadius: 24 },
  card: { borderRadius: 22 },
}));
