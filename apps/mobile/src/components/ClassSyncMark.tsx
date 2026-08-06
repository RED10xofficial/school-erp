import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ClassSyncMarkProps = {
  name: string;
  tagline?: string;
  compact?: boolean;
  divider?: boolean;
  ring?: boolean;
  badgeSize?: number;
};

function BookHeartMark({ size }: { size: number }) {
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

function PaperPlaneDoodle() {
  return (
    <Svg width={36} height={28} viewBox="0 0 36 28" accessibilityElementsHidden>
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
  badgeSize,
}: ClassSyncMarkProps) {
  const badge = badgeSize ?? (compact ? 56 : 78);
  const showDivider = divider || !!tagline;
  return (
    <View style={styles.wrap}>
      <View style={styles.badgeStack}>
        {ring ? (
          <View style={styles.plane} pointerEvents="none">
            <PaperPlaneDoodle />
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
      <Text style={[styles.name, compact && styles.nameCompact]}>{name}</Text>
      {showDivider ? (
        <View style={styles.dividerRow} accessibilityElementsHidden>
          <View style={styles.dividerLine} />
          <Text style={styles.heart}>♥</Text>
          <View style={styles.dividerLine} />
        </View>
      ) : null}
      {tagline ? <Text style={styles.tagline}>{tagline}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 8,
  },
  badgeStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  plane: {
    position: 'absolute',
    top: -8,
    right: -32,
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
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: 32,
    color: colors.primaryBrand,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  nameCompact: {
    fontSize: typeScale.display,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'stretch',
    paddingHorizontal: spacing.md,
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
    color: colors.text,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
    lineHeight: 24,
  },
});
