import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { CARD_GAP, CARD_PADDING, CARD_RADIUS, dashboardTones } from './dashboard-theme';

type DashboardCardProps = {
  children: ReactNode;
  /** Placement inside a row, e.g. `flex`. */
  style?: StyleProp<ViewStyle>;
  /** Makes the whole card a button; pass `accessibilityLabel` with it. */
  onPress?: () => void;
  accessibilityLabel?: string;
};

/** Quiet white card. The report card is the only strong surface on the home screen. */
export function DashboardCard({
  children,
  style,
  onPress,
  accessibilityLabel,
}: DashboardCardProps) {
  const styles = useStyles();
  if (!onPress) {
    return (
      <View
        style={[styles.card, style]}
        accessible={!!accessibilityLabel}
        accessibilityLabel={accessibilityLabel}
      >
        {children}
      </View>
    );
  }
  return (
    <GlassPressable
      style={[styles.card, style]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </GlassPressable>
  );
}

export function DashboardCardTitle({
  children,
  trailing,
}: {
  children: string;
  trailing?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.titleRow}>
      <Text
        style={styles.title}
        numberOfLines={2}
        maxFontSizeMultiplier={1.3}
        accessibilityRole="header"
      >
        {children}
      </Text>
      {trailing}
    </View>
  );
}

/** Teal gradient disc with a pale rim, used behind the logo and the stat icons. */
export function BrandDisc({ size, children }: { size: number; children: ReactNode }) {
  const styles = useStyles();
  const tones = dashboardTones(useAppTheme());
  return (
    <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2 }]}>
      <Svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        style={styles.discArt}
        accessibilityElementsHidden
      >
        <Defs>
          <LinearGradient id="disc" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={tones.brandStart} />
            <Stop offset="1" stopColor={tones.brandEnd} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={24}
          cy={24}
          r={23}
          fill="url(#disc)"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth={1.4}
        />
      </Svg>
      {children}
    </View>
  );
}

const useStyles = createThemedStyles((theme) => {
  const tones = dashboardTones(theme);
  return {
    card: {
      borderRadius: CARD_RADIUS,
      borderCurve: 'continuous',
      padding: CARD_PADDING,
      gap: CARD_GAP,
      backgroundColor: tones.cardFill,
      boxShadow: tones.cardShadow,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    title: {
      flexShrink: 1,
      fontSize: 17,
      lineHeight: 23,
      fontFamily: fonts.semibold,
      color: tones.ink,
    },
    disc: {
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0px 3px 8px rgba(11, 111, 105, 0.25)',
    },
    discArt: { position: 'absolute' },
  };
});
