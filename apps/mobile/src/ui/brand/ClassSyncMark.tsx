import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

/** Glass mock artboard — 576×1024. */
const MOCK_WIDTH = 576;

type ClassSyncMarkProps = {
  name: string;
  tagline?: string;
  compact?: boolean;
  divider?: boolean;
  ring?: boolean;
  /** Larger wordmark + badge for splash / welcome hero slab. */
  hero?: boolean;
  badgeSize?: number;
};

export function BookHeartMark({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden>
      <Path
        d="M8 16c0-1.4 1-2.6 2.4-3C14.2 12 18.4 13.2 22 16v20c-3.8-2.4-7.8-3.4-11.6-2.6C8.8 33.8 8 35 8 36.4V16Z"
        fill={colors.primaryForeground}
      />
      <Path
        d="M40 16c0-1.4-1-2.6-2.4-3C33.8 12 29.6 13.2 26 16v20c3.8-2.4 7.8-3.4 11.6-2.6 1.6.4 2.4 1.6 2.4 3V16Z"
        fill={colors.primaryForeground}
      />
      <Path
        d="M24 8.2c.7-1.2 2.2-1.7 3.5-1.1 1.4.6 2 2.2 1.6 3.6-.3.9-1 1.6-1.8 2.1L24 15l-3.3-2.2c-.8-.5-1.5-1.2-1.8-2.1-.4-1.4.2-3 1.6-3.6 1.3-.6 2.8-.1 3.5 1.1Z"
        fill={colors.primaryForeground}
      />
    </Svg>
  );
}

function PaperPlaneDoodle({ scale }: { scale: number }) {
  const w = Math.round(36 * scale);
  const h = Math.round(28 * scale);
  return (
    <Svg width={w} height={h} viewBox="0 0 36 28" accessibilityElementsHidden>
      <Path
        d="M3 14 L33 4 L18 24 L16 16 Z"
        fill="none"
        stroke="rgba(42,120,110,0.28)"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Path d="M16 16 L33 4" stroke="rgba(42,120,110,0.28)" strokeWidth={1.2} />
    </Svg>
  );
}

/** ClassSync emblem — open book + heart (rev 3). */
export function ClassSyncMark({
  name,
  tagline,
  compact = false,
  divider = false,
  ring = false,
  hero = false,
  badgeSize,
}: ClassSyncMarkProps) {
  const { width: screenW } = useWindowDimensions();
  const mockScale = screenW / MOCK_WIDTH;
  const badge =
    badgeSize ??
    (hero
      ? Math.max(88, Math.round(typeScale.badgeHero * mockScale))
      : compact
        ? 56
        : 64);
  const wordmarkSize = hero
    ? Math.max(36, Math.round(typeScale.wordmark * mockScale))
    : undefined;
  const taglineSize = hero ? Math.max(14, Math.round(17 * mockScale)) : undefined;
  const taglineLine = hero ? Math.max(20, Math.round(24 * mockScale)) : undefined;
  const showDivider = divider || !!tagline;

  return (
    <View style={[styles.wrap, hero && styles.wrapHero]}>
      <View style={styles.badgeStack}>
        {ring ? (
          <View
            style={[
              styles.plane,
              hero && { top: -6 * mockScale, right: -52 * mockScale },
            ]}
            pointerEvents="none"
          >
            <PaperPlaneDoodle scale={hero ? mockScale : 1} />
          </View>
        ) : null}
        <View
          style={[styles.badge, ring && styles.badgeRing, { width: badge, height: badge }]}
          accessibilityRole="image"
          accessibilityLabel={name}
        >
          <BookHeartMark size={Math.round(badge * 0.48)} />
        </View>
      </View>
      <Text
        style={[
          styles.name,
          compact && styles.nameCompact,
          hero && styles.nameHero,
          hero && wordmarkSize ? { fontSize: wordmarkSize } : null,
        ]}
      >
        {name}
      </Text>
      {showDivider ? (
        <View style={[styles.dividerRow, hero && styles.dividerRowHero]} accessibilityElementsHidden>
          <View style={styles.dividerLine} />
          <Text style={[styles.heart, hero && { fontSize: Math.round(12 * mockScale) }]}>♥</Text>
          <View style={styles.dividerLine} />
        </View>
      ) : null}
      {tagline ? (
        <Text
          style={[
            styles.tagline,
            hero && styles.taglineHero,
            hero && taglineSize ? { fontSize: taglineSize, lineHeight: taglineLine } : null,
          ]}
        >
          {tagline}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 8,
  },
  wrapHero: {
    gap: 10,
    marginTop: 0,
    width: '100%',
  },
  badgeStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  plane: {
    position: 'absolute',
    top: -4,
    right: -40,
    opacity: 0.9,
  },
  badge: {
    borderRadius: radius.full,
    backgroundColor: colors.primaryBrand,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#006D6D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 3,
  },
  badgeRing: {
    borderWidth: 2.5,
    borderColor: 'rgba(255,255,255,0.78)',
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.brand,
    color: colors.primaryBrand,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  nameCompact: {
    fontSize: typeScale.display,
  },
  nameHero: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.wordmark,
    letterSpacing: -0.9,
    marginTop: 6,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'stretch',
    paddingHorizontal: spacing.md,
    marginTop: 2,
  },
  dividerRowHero: {
    paddingHorizontal: spacing.xl,
    marginTop: 0,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.primaryAccent,
    opacity: 0.45,
  },
  heart: {
    color: colors.primaryBrand,
    fontSize: typeScale.caption,
  },
  tagline: {
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
    lineHeight: 24,
  },
  taglineHero: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.text,
    paddingHorizontal: spacing.lg,
    marginTop: 4,
  },
});
