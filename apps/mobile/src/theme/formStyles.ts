import { StyleSheet } from 'react-native';
import { colors, radius, spacing, touch, type as typeScale } from './tokens';
import { fonts } from './typography';

export const formStyles = StyleSheet.create({
  primaryButtonShell: {
    marginTop: spacing.sm,
    alignSelf: 'stretch',
  },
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
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.profileSheetInputBorder,
    backgroundColor: colors.profileSheetInputBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    overflow: 'hidden',
  },
  secondaryButtonText: {
    color: colors.profileSheetText,
    fontSize: typeScale.button,
    fontFamily: fonts.semibold,
  },
  primaryButtonText: {
    color: colors.primaryForeground,
    fontSize: 17,
    fontFamily: fonts.semibold,
    letterSpacing: 0.2,
  },
  primaryButtonPressed: { opacity: 0.9 },
  secondaryButtonPressed: { opacity: 0.85 },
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
    color: colors.primaryOnDark,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
  },
  errorBox: {
    backgroundColor: colors.errorOnDarkBg,
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  errorText: {
    color: colors.errorOnDark,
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
