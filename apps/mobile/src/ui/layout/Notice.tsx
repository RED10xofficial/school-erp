import { Text, View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { toneColors, type Tone } from '../../theme/tones';
import { radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type NoticeProps = {
  message: string;
  title?: string;
  tone?: Exclude<Tone, 'neutral'>;
};

/** Inline tinted banner for action errors, consent/freeze states and confirmations. */
export function Notice({ message, title, tone = 'danger' }: NoticeProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { fg, bg } = toneColors(colors, tone);

  return (
    <View
      style={[styles.box, { backgroundColor: bg }]}
      accessibilityRole={tone === 'danger' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
    >
      {title ? <Text style={[styles.title, { color: fg }]}>{title}</Text> : null}
      <Text style={[styles.message, { color: fg }]}>{message}</Text>
    </View>
  );
}

const useStyles = createThemedStyles(() => ({
  box: {
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    gap: 2,
  },
  title: { fontSize: typeScale.body, fontFamily: fonts.semibold },
  message: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular },
}));
