import type { ComponentType } from 'react';
import { Text, View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../glass/GlassButton';
import { IconTile } from './IconTile';

type EmptyStateProps = {
  title: string;
  message?: string;
  Icon?: ComponentType<{ color: string; size?: number }>;
  action?: { label: string; onPress: () => void };
  tone?: 'info' | 'danger';
};

/** Centered message for empty lists and load failures; the action says what to do next. */
export function EmptyState({ title, message, Icon, action, tone = 'info' }: EmptyStateProps) {
  const styles = useStyles();

  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      {Icon ? <IconTile Icon={Icon} tone={tone} /> : null}
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {action ? (
        <GlassButton variant="secondary" onPress={action.onPress} style={styles.action}>
          {action.label}
        </GlassButton>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  wrap: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  title: {
    fontSize: typeScale.headline,
    fontFamily: fonts.semibold,
    color: colors.text,
    textAlign: 'center',
  },
  message: {
    fontSize: typeScale.link,
    lineHeight: 20,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 320,
  },
  action: { marginTop: spacing.sm, alignSelf: 'center', minWidth: 160 },
}));
