import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { LinkedChildSummary } from '../lib/api';
import { colors, glassLight, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';
import { ChildPickerCard } from './ChildPickerCard';
import { SearchChildTile } from './ChildAvatarTile';

type ChildSelectCarouselProps = {
  items: LinkedChildSummary[];
  selectedId: string | null;
  selectingId: string | null;
  hasMore: boolean;
  searchLabel: string;
  onSelect: (child: LinkedChildSummary) => void;
  onSearch: () => void;
  onShift: (delta: -1 | 1) => void;
  startIndex: number;
};

/** Horizontal glass child cards + chevrons (ref child-select mock). */
export function ChildSelectCarousel({
  items,
  selectedId,
  selectingId,
  hasMore,
  searchLabel,
  onSelect,
  onSearch,
  onShift,
  startIndex,
}: ChildSelectCarouselProps) {
  const window = items.slice(startIndex, startIndex + 3);
  const canLeft = startIndex > 0;
  const canRight = startIndex + 3 < items.length || hasMore;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => canLeft && onShift(-1)}
        disabled={!canLeft}
        style={[styles.chevron, !canLeft && styles.chevronOff]}
        accessibilityRole="button"
        accessibilityLabel="Previous children"
      >
        <Text style={styles.chevronLabel}>‹</Text>
      </Pressable>
      <View style={styles.cards}>
        {window.map((child) => (
          <ChildPickerCard
            key={child.student_id}
            child={child}
            selected={selectedId === child.student_id}
            selecting={selectingId === child.student_id}
            disabled={selectingId != null}
            onPress={() => onSelect(child)}
          />
        ))}
        {hasMore && window.length < 3 ? (
          <SearchChildTile
            size={104}
            theme="light"
            label={searchLabel}
            disabled={selectingId != null}
            onPress={onSearch}
          />
        ) : null}
      </View>
      <Pressable
        onPress={() =>
          (canRight || hasMore) &&
          (hasMore && startIndex + 3 >= items.length ? onSearch() : onShift(1))
        }
        disabled={!canRight && !hasMore}
        style={[styles.chevron, !canRight && !hasMore && styles.chevronOff]}
        accessibilityRole="button"
        accessibilityLabel="Next children"
      >
        <Text style={styles.chevronLabel}>›</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: spacing.sm,
  },
  cards: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  chevron: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glassLight.chromeBorder,
    minWidth: touch.min,
    minHeight: touch.min,
  },
  chevronOff: { opacity: 0.35 },
  chevronLabel: {
    fontSize: 22,
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
    lineHeight: 24,
    marginTop: -2,
  },
});
