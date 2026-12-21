import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../glass/GlassPressable';
import { ChevronRightIcon } from '../icons/TabIcons';

type ScreenHeaderProps = {
  title: string;
  /** Context line under the title — e.g. the active child's name in parent mode. */
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  /** Trailing control aligned with the title (compact button, icon button). */
  action?: ReactNode;
};

/** Large-title header shared by every in-app screen. */
export function ScreenHeader({ title, subtitle, onBack, backLabel, action }: ScreenHeaderProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const back = backLabel ?? t('chat.back');

  return (
    <View style={styles.wrap}>
      {onBack ? (
        <GlassPressable
          onPress={onBack}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel={back}
          hitSlop={8}
          style={styles.back}
        >
          <View style={styles.backIcon}>
            <ChevronRightIcon color={colors.primaryAccent} size={22} />
          </View>
          <Text style={styles.backLabel}>{back}</Text>
        </GlassPressable>
      ) : null}
      <View style={styles.titleRow}>
        <View style={styles.titles}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {action}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  wrap: { gap: spacing.sm, marginBottom: spacing.sm },
  back: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touch.min,
    marginLeft: -6,
  },
  backIcon: { transform: [{ scaleX: -1 }] },
  backLabel: { fontSize: typeScale.input, fontFamily: fonts.semibold, color: colors.primaryAccent },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  titles: { flex: 1, gap: 2 },
  title: {
    fontSize: typeScale.largeTitle,
    lineHeight: typeScale.largeTitle * 1.2,
    fontFamily: fonts.semibold,
    color: colors.text,
    letterSpacing: -0.4,
  },
  subtitle: { fontSize: typeScale.body, lineHeight: typeScale.body * 1.4, fontFamily: fonts.regular, color: colors.textMuted },
}));
