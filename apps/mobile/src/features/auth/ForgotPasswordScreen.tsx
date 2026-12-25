import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ClassSyncMark } from '../../ui/brand/ClassSyncMark';
import { GlassButton } from '../../ui/glass/GlassButton';
import { LiquidGlassSplashBase } from '../../ui/brand/LiquidGlassSplashBase';
import { forgotPasswordMobile } from '../../api/auth';
import { colors, glassLight, radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type ForgotPasswordScreenProps = {
  onBack: () => void;
};

/** Forgot password — clean classroom glass (no kids stickers). */
export function ForgotPasswordScreen({ onBack }: ForgotPasswordScreenProps) {
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
  const [identifierFocused, setIdentifierFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setLoading(true);
    setError(null);
    try {
      const result = await forgotPasswordMobile(identifier.trim());
      if (!result.ok && result.status !== 202) {
        setError(t('auth.error.generic'));
        return;
      }
      setSent(true);
    } catch {
      setError(t('auth.error.generic'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <LiquidGlassSplashBase lift="form" showLanguageSwitcher>
      <ClassSyncMark name={t('app.name')} />
      <Text style={styles.heading}>{t('auth.forgot.title')}</Text>

      {sent ? (
        <>
          <Text style={styles.body}>{t('auth.forgot.success')}</Text>
          <Text style={styles.body}>{t('auth.forgot.office')}</Text>
        </>
      ) : (
        <>
          {error ? (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t('auth.forgot.identifier')}</Text>
            <TextInput
              style={[styles.input, identifierFocused && styles.inputFocused]}
              value={identifier}
              onChangeText={setIdentifier}
              placeholder={t('auth.forgot.identifierPlaceholder')}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              accessibilityLabel={t('auth.forgot.identifier')}
              onFocus={() => setIdentifierFocused(true)}
              onBlur={() => setIdentifierFocused(false)}
            />
          </View>
          <GlassButton onPress={handleSubmit} loading={loading} style={styles.cta}>
            {t('auth.forgot.submit')}
          </GlassButton>
        </>
      )}

      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        style={styles.back}
        accessibilityLabel={t('auth.forgot.back')}
      >
        <Text style={styles.backLabel}>{t('auth.forgot.back')}</Text>
      </Pressable>
    </LiquidGlassSplashBase>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.title,
    color: colors.text,
    textAlign: 'center',
  },
  body: {
    fontSize: typeScale.input,
    lineHeight: 24,
    fontFamily: fonts.regular,
    color: colors.text,
    textAlign: 'center',
  },
  fieldGroup: {
    alignSelf: 'stretch',
    gap: spacing.sm,
  },
  label: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  input: {
    alignSelf: 'stretch',
    minHeight: touch.comfort,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    backgroundColor: glassLight.fieldFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glassLight.chromeBorder,
  },
  inputFocused: {
    backgroundColor: glassLight.fieldFillFocused,
    borderWidth: glassLight.focusRingWidth,
    borderColor: colors.primaryAccent,
  },
  cta: {
    width: '100%',
    marginTop: spacing.sm,
  },
  back: {
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  backLabel: {
    color: colors.primaryAccent,
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
  },
  errorBox: {
    backgroundColor: colors.errorMuted,
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignSelf: 'stretch',
  },
  errorText: {
    color: colors.error,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
  },
});
