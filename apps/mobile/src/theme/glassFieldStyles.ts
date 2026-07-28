import { StyleSheet } from 'react-native';

import { colors, glass, radius, spacing, touch, type as typeScale } from './tokens';
import { fonts } from './typography';

/** Layout for inputs on dark glass — fill/blur from GlassSurface. */
export const glassFieldStyles = StyleSheet.create({
  group: {
    alignSelf: 'stretch',
    width: '100%',
    gap: spacing.sm,
  },
  label: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  shell: {
    alignSelf: 'stretch',
    width: '100%',
    minHeight: touch.comfort,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
  },
  shellFocused: {
    borderWidth: glass.focusRingWidth,
    borderColor: colors.primaryOnDark,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    minHeight: touch.comfort,
    gap: spacing.sm,
  },
  icon: {
    width: 24,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    minHeight: touch.min,
    fontSize: typeScale.input,
    lineHeight: typeScale.input * 1.35,
    fontFamily: fonts.regular,
    color: colors.profileSheetText,
    paddingVertical: spacing.sm,
  },
  toggle: {
    flexShrink: 0,
    minWidth: touch.min,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
