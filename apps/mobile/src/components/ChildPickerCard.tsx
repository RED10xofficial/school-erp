import { ActivityIndicator, Image, Platform, StyleSheet, Text, View } from 'react-native';

import { splashBoySource, splashGirlSource } from '../assets/images';
import type { LinkedChildSummary } from '../lib/api';
import { colors, glassLight, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';
import { GradCapIcon } from './ChildPickerIcons';
import { GlassPressable } from './GlassPressable';

type ChildPickerCardProps = {
  child: LinkedChildSummary;
  selected?: boolean;
  selecting?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** Dot-style initials — mock "A.R" / "N.M". */
export function childDotInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
  return `${parts[0]![0]}.${parts[parts.length - 1]![0]}`.toUpperCase();
}

function avatarPlaceholderForId(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash + id.charCodeAt(i) * (i + 1)) % 997;
  return hash % 2 === 0 ? splashBoySource : splashGirlSource;
}

/** Glass child card — ref mobile-child-select-glass. */
export function ChildPickerCard({
  child,
  selected = false,
  selecting = false,
  disabled = false,
  onPress,
}: ChildPickerCardProps) {
  const label = `${child.display_name}, ${child.class_name} ${child.division_name}`;

  return (
    <GlassPressable
      haptic="light"
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: selecting, disabled, selected }}
      style={styles.hit}
    >
      <View style={[styles.card, selected && styles.cardSelected]}>
        {selected ? (
          <View style={styles.checkBadge} accessibilityElementsHidden>
            <Text style={styles.checkMark}>✓</Text>
          </View>
        ) : null}
        <View style={styles.avatarRing}>
          {selecting ? (
            <ActivityIndicator color={colors.primaryAccent} />
          ) : (
            <Image
              source={avatarPlaceholderForId(child.student_id)}
              style={styles.avatar}
              accessibilityIgnoresInvertColors
            />
          )}
        </View>
        <Text style={styles.initials} numberOfLines={1}>
          {childDotInitials(child.display_name)}
        </Text>
        <View style={styles.gradeBadge}>
          <GradCapIcon size={12} />
          <Text style={styles.gradeText} numberOfLines={1}>
            {child.class_name}
          </Text>
        </View>
      </View>
    </GlassPressable>
  );
}

const CARD_W = 104;

const styles = StyleSheet.create({
  hit: {
    width: CARD_W,
  },
  card: {
    width: CARD_W,
    borderRadius: radius.xl,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glassLight.chromeBorder,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    gap: 6,
    ...Platform.select({
      ios: {
        shadowColor: '#143833',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: { elevation: 2 },
    }),
  },
  cardSelected: {
    borderWidth: 2,
    borderColor: colors.primaryAccent,
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryAccent,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.45,
        shadowRadius: 10,
      },
      android: { elevation: 4 },
    }),
  },
  checkBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: radius.full,
    backgroundColor: colors.primaryAccent,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    borderWidth: 2,
    borderColor: colors.surfaceElevated,
  },
  checkMark: {
    color: colors.primaryForeground,
    fontSize: 11,
    fontFamily: fonts.semibold,
    lineHeight: 13,
  },
  avatarRing: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceSunken,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.92)',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
  },
  initials: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.text,
    letterSpacing: 0.3,
  },
  gradeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0, 117, 110, 0.08)',
  },
  gradeText: {
    flexShrink: 1,
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
});
