import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { GlassPressable } from '../../ui/glass/GlassPressable';
import type { LinkedChildSummary } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { avatarPalette, radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

function SearchGlyph({ size, color }: { size: number; color: string }) {
  const s = size * 0.42;
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Circle cx="11" cy="11" r="6.5" stroke={color} strokeWidth={2} fill="none" />
      <Path d="M16.5 16.5L21 21" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

type ChildAvatarTileProps = {
  child: LinkedChildSummary;
  size: number;
  selecting?: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** Light liquid-glass switcher (default) or legacy dark hill. */
  theme?: 'light' | 'dark';
  /** Compact profile cell — rounded square + name below. */
  variant?: 'default' | 'netflix';
  selected?: boolean;
};

export function childInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function avatarColorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash + id.charCodeAt(i) * (i + 1)) % 997;
  return avatarPalette[hash % avatarPalette.length]!;
}

export function ChildAvatarTile({
  child,
  size,
  selecting = false,
  onPress,
  disabled = false,
  theme = 'light',
  variant = 'default',
  selected = false,
}: ChildAvatarTileProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const fill = avatarColorForId(child.student_id);
  const label = `${child.display_name}, ${child.class_name} ${child.division_name}`;
  const dark = theme === 'dark';
  const netflix = variant === 'netflix';
  const initialSize = Math.max(18, Math.round(size * 0.34));

  return (
    <GlassPressable
      haptic="light"
      style={[styles.tile, netflix && styles.tileNetflix, { width: size }]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: selecting, disabled, selected }}
    >
      <View
        style={[
          styles.avatar,
          netflix && styles.avatarSquare,
          dark ? styles.avatarRingDark : styles.avatarRingLight,
          selected && styles.avatarSelected,
          { width: size, height: size, backgroundColor: fill },
        ]}
      >
        {selecting ? (
          <ActivityIndicator color={colors.primaryForeground} />
        ) : (
          <Text style={[styles.initials, { fontSize: initialSize }]} numberOfLines={1}>
            {childInitials(child.display_name)}
          </Text>
        )}
        {selected ? (
          <View style={styles.checkBadge} accessibilityElementsHidden>
            <Text style={styles.checkMark}>✓</Text>
          </View>
        ) : null}
      </View>
      <Text
        style={[styles.name, dark && styles.nameDark, netflix && styles.nameNetflix]}
        numberOfLines={netflix ? 1 : 2}
      >
        {child.display_name}
      </Text>
      <Text style={[styles.meta, dark && styles.metaDark, netflix && styles.metaNetflix]} numberOfLines={1}>
        {child.class_name} · {child.division_name}
      </Text>
    </GlassPressable>
  );
}

type ChildAvatarMarkProps = {
  child: LinkedChildSummary;
  size?: number;
};

type SearchChildTileProps = {
  size: number;
  onPress: () => void;
  label: string;
  disabled?: boolean;
  theme?: 'light' | 'dark';
};

/** Fourth gate cell — opens full account list / search. */
export function SearchChildTile({
  size,
  onPress,
  label,
  disabled = false,
  theme = 'light',
}: SearchChildTileProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const dark = theme === 'dark';
  const glyph = dark ? colors.primaryOnDark : colors.primaryAccent;

  return (
    <GlassPressable
      haptic="light"
      style={[styles.tile, styles.tileNetflix, { width: size }]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View
        style={[
          styles.avatar,
          styles.avatarSquare,
          dark ? styles.searchAvatarDark : styles.searchAvatarLight,
          { width: size, height: size },
        ]}
      >
        <SearchGlyph size={size} color={glyph} />
      </View>
      <Text
        style={[styles.name, dark ? styles.nameDark : null, styles.nameNetflix]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </GlassPressable>
  );
}

export function ChildAvatarMark({ child, size = 28 }: ChildAvatarMarkProps) {
  const styles = useStyles();
  const fontSize = Math.max(typeScale.avatarInitialSm, Math.round(size * 0.36));
  return (
    <View
      style={[
        styles.mark,
        { width: size, height: size, backgroundColor: avatarColorForId(child.student_id) },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Text style={[styles.markInitials, { fontSize }]} numberOfLines={1}>
        {childInitials(child.display_name)}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  tile: {
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.min,
  },
  tileNetflix: {
    gap: spacing.sm,
    minHeight: 0,
  },
  avatar: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarSquare: {
    borderRadius: radius.xl,
  },
  avatarRingLight: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryAccent,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
      },
      android: { elevation: 2 },
    }),
  },
  avatarRingDark: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  avatarSelected: {
    borderWidth: 2,
    borderColor: colors.primaryAccent,
  },
  checkBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: radius.full,
    backgroundColor: colors.accentFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    color: colors.primaryForeground,
    fontSize: 11,
    fontFamily: fonts.semibold,
    lineHeight: 13,
  },
  metaNetflix: {
    fontSize: typeScale.caption,
  },
  searchAvatarLight: {
    backgroundColor: glass.fieldFill,
    borderWidth: 1.5,
    borderColor: colors.primaryAccent,
    borderStyle: 'dashed',
  },
  searchAvatarDark: {
    backgroundColor: colors.profileSheetInputBg,
    borderWidth: 1.5,
    borderColor: colors.profileSheetInputBorder,
    borderStyle: 'dashed',
  },
  initials: {
    fontSize: typeScale.avatarInitial,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
  },
  name: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.text,
    textAlign: 'center',
    width: '100%',
  },
  meta: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    width: '100%',
  },
  nameDark: { color: colors.profileSheetText },
  nameNetflix: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    marginTop: spacing.sm,
  },
  metaDark: { color: colors.profileSheetMuted },
  mark: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  markInitials: {
    fontSize: typeScale.avatarInitialSm,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
  },
}));
