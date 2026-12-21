import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';
import { ChevronRightIcon } from '../icons/TabIcons';

type ListRowProps = {
  title: string;
  subtitle?: string;
  /** Lines of subtitle before truncation; omit to show it all. */
  subtitleLines?: number;
  /** Small text under the subtitle — timestamps, authors. */
  meta?: string;
  leading?: ReactNode;
  /** Right-aligned element (status pill, value). A chevron is added automatically for pressable rows. */
  trailing?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Extra content under the text column, e.g. row actions. */
  children?: ReactNode;
};

/** Standard row inside a `ListGroup`. */
export function ListRow({
  title,
  subtitle,
  subtitleLines,
  meta,
  leading,
  trailing,
  onPress,
  disabled,
  accessibilityLabel,
  children,
}: ListRowProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();

  const body = (
    <View style={[styles.row, children ? styles.rowTop : null]}>
      {leading}
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={subtitleLines}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {children}
      </View>
      {trailing}
      {onPress ? <ChevronRightIcon color={colors.textTertiary} size={18} /> : null}
    </View>
  );

  if (!onPress) return body;

  return (
    <GlassPressable
      onPress={onPress}
      disabled={disabled}
      haptic="light"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: Boolean(disabled) }}
    >
      {body}
    </GlassPressable>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  rowTop: { alignItems: 'flex-start' },
  text: { flex: 1, gap: 3 },
  title: { fontSize: typeScale.body + 1, lineHeight: 22, fontFamily: fonts.semibold, color: colors.text },
  subtitle: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
  meta: { fontSize: typeScale.caption, lineHeight: 16, fontFamily: fonts.regular, color: colors.textTertiary },
}));
