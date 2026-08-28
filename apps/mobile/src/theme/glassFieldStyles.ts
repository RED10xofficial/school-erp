import { StyleSheet } from 'react-native';

import { colors, glass, radius, spacing, touch, type as typeScale } from './tokens';
import { fonts } from './typography';

/** Field layout on light glass — fill/blur from GlassSurface (matches leave apply). */
export const glassFieldStyles = StyleSheet.create({
  group: {
    alignSelf: 'stretch',
    width: '100%',
    gap: spacing.sm,
  },
  label: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  shell: {
    alignSelf: 'stretch',
    width: '100%',
    minHeight: touch.comfort,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
  },
  shellFocused: {
    borderWidth: glass.focusRingWidth,
    borderColor: colors.primaryBrand,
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
    color: colors.text,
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
