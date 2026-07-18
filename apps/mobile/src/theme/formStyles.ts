import { StyleSheet } from 'react-native';
import { colors, radius, spacing, touch, type as typeScale } from './tokens';
import { fonts } from './typography';

export const formStyles = StyleSheet.create({
  primaryButton: {
    minHeight: touch.comfort,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
  },
  primaryButtonDisabled: { opacity: 0.7 },
  secondaryButton: {
    minHeight: touch.comfort,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: typeScale.button,
    fontFamily: fonts.semibold,
  },
  primaryButtonText: {
    color: colors.primaryForeground,
    fontSize: typeScale.button,
    fontFamily: fonts.semibold,
  },
  forgotRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: -spacing.sm,
  },
  textLink: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  textLinkLabel: {
    color: colors.primary,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
  },
  errorBox: {
    backgroundColor: colors.errorMuted,
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  errorText: {
    color: colors.error,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
  },
  input: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceSunken,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
