import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

const heroTextShadow = {
  textShadowColor: 'rgba(0, 0, 0, 0.9)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 6,
} as const;

type HillHeroTitlesProps = {
  brand: string;
  title: string;
  style?: StyleProp<ViewStyle>;
};

/** Shared hill-hero heading — small brand + large title (account switcher / auth). */
export function HillHeroTitles({ brand, title, style }: HillHeroTitlesProps) {
  return (
    <View style={[styles.wrap, style]} pointerEvents="none">
      <Text style={[styles.brand, heroTextShadow]} accessibilityRole="header">
        {brand}
      </Text>
      <Text style={[styles.title, heroTextShadow]}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  brand: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
    textAlign: 'center',
  },
  title: {
    fontSize: typeScale.display,
    lineHeight: typeScale.display * 1.25,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
    textAlign: 'center',
  },
});
