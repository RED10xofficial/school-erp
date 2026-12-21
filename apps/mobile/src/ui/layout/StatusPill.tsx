import { Text, View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { toneColors, type Tone } from '../../theme/tones';
import { radius, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

/** Compact status label: leave state, enrolment, attendance mark. */
export function StatusPill({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { fg, bg } = toneColors(colors, tone);

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <View style={[styles.dot, { backgroundColor: fg }]} />
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

const useStyles = createThemedStyles(() => ({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { fontSize: typeScale.caption, fontFamily: fonts.semibold },
}));
