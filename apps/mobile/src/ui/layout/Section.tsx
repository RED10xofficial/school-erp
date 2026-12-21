import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';

type SectionProps = {
  title?: string;
  /** Trailing text link, e.g. "View all". */
  action?: { label: string; onPress: () => void };
  /** Helper copy under the content. */
  footnote?: string;
  children: ReactNode;
};

/** Titled content group; spacing between sections comes from the screen. */
export function Section({ title, action, footnote, children }: SectionProps) {
  const styles = useStyles();

  return (
    <View style={styles.wrap}>
      {title || action ? (
        <View style={styles.header}>
          {title ? (
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {action ? (
            <GlassPressable
              onPress={action.onPress}
              haptic="light"
              accessibilityRole="button"
              accessibilityLabel={action.label}
              hitSlop={8}
              style={styles.action}
            >
              <Text style={styles.actionLabel}>{action.label}</Text>
            </GlassPressable>
          ) : null}
        </View>
      ) : null}
      {children}
      {footnote ? <Text style={styles.footnote}>{footnote}</Text> : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  wrap: { gap: spacing.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: 4,
  },
  title: { flex: 1, fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  action: { minHeight: touch.min, justifyContent: 'center' },
  actionLabel: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.primaryAccent },
  footnote: {
    fontSize: typeScale.caption,
    lineHeight: typeScale.caption * 1.5,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    paddingHorizontal: 4,
  },
}));
