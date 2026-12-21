import type { ComponentType } from 'react';
import { View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { toneColors, type Tone } from '../../theme/tones';
import { radius } from '../../theme/tokens';

type IconTileProps = {
  Icon: ComponentType<{ color: string; size?: number }>;
  tone?: Tone;
};

/** 36pt tinted square that leads a list row. */
export function IconTile({ Icon, tone = 'info' }: IconTileProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { fg, bg } = toneColors(colors, tone);

  return (
    <View style={[styles.tile, { backgroundColor: bg }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon color={fg} size={20} />
    </View>
  );
}

const useStyles = createThemedStyles(() => ({
  tile: {
    width: 36,
    height: 36,
    borderRadius: radius.md + 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
