import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';

import { GlassPressable } from './GlassPressable';
import Svg, { Circle, Path } from 'react-native-svg';

import type { LinkedChildSummary } from '../lib/api';
import {
  avatarPalette,
  colors,
  radius,
  spacing,
  touch,
  type as typeScale,
} from '../theme/tokens';
import { fonts } from '../theme/typography';

function SearchGlyph({ size }: { size: number }) {
  const s = size * 0.42;
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Circle cx="11" cy="11" r="6.5" stroke={colors.primaryOnDark} strokeWidth={2} fill="none" />
      <Path
        d="M16.5 16.5L21 21"
        stroke={colors.primaryOnDark}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

type ChildAvatarTileProps = {
  child: LinkedChildSummary;
  size: number;
  selecting?: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** Dark hill sheet (child switcher). */
  theme?: 'light' | 'dark';
  /** Compact Netflix-style profile cell (name only, tight spacing). */
  variant?: 'default' | 'netflix';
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
}: ChildAvatarTileProps) {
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
      accessibilityState={{ busy: selecting, disabled }}
    >
      <View
        style={[
          styles.avatar,
          netflix && styles.avatarNetflix,
          styles.avatarGlassRing,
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
      </View>
      <Text
        style={[styles.name, dark && styles.nameDark, netflix && styles.nameNetflix]}
        numberOfLines={netflix ? 1 : 2}
      >
        {child.display_name}
      </Text>
      {netflix ? null : (
        <Text style={[styles.meta, dark && styles.metaDark]} numberOfLines={1}>
          {child.class_name} · {child.division_name}
        </Text>
      )}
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
};

/** Fourth Netflix-style cell — opens full account list. */
export function SearchChildTile({ size, onPress, label, disabled = false }: SearchChildTileProps) {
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
          styles.avatarNetflix,
          styles.searchAvatar,
          { width: size, height: size },
        ]}
      >
        <SearchGlyph size={size} />
      </View>
      <Text style={[styles.name, styles.nameDark, styles.nameNetflix]} numberOfLines={1}>
        {label}
      </Text>
    </GlassPressable>
  );
}
export function ChildAvatarMark({ child, size = 28 }: ChildAvatarMarkProps) {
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

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.min,
  },
  tileNetflix: {
    gap: spacing.sm,
    minHeight: 0,
  },
  pressed: { opacity: 0.75 },
  avatar: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGlassRing: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    ...Platform.select({
      ios: {
        shadowColor: '#FFFFFF',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.15,
        shadowRadius: 2,
      },
      android: { elevation: 2 },
    }),
  },
  avatarNetflix: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  searchAvatar: {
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
});
