import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ClassSyncMark } from '../../ui/brand/ClassSyncMark';
import { GlassButton } from '../../ui/glass/GlassButton';
import { LiquidGlassSplashBase } from '../../ui/brand/LiquidGlassSplashBase';
import { resetPasswordMobile } from '../../api/auth';
import { colors, glassLight, radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type ResetPasswordScreenProps = {
  token: string;
  onBack: () => void;
};

/** Reset password — clean classroom glass (no kids stickers). */
export function ResetPasswordScreen({ token, onBack }: ResetPasswordScreenProps) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [confirmFocused, setConfirmFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (password !== confirm) {
      setError(t('auth.error.mismatch'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await resetPasswordMobile(token, password);
      if (!result.ok) {
        setError(
          t(
            result.status === 422
              ? 'auth.error.resetInvalid'
              : result.status === 400
                ? 'auth.validation.passwordMin'
                : 'auth.error.generic',
          ),
        );
        return;
      }
      setDone(true);
    } catch {
      setError(t('auth.error.generic'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <LiquidGlassSplashBase lift="form" showLanguageSwitcher>
      <ClassSyncMark name={t('app.name')} />
      <Text style={styles.heading}>{t('auth.reset.title')}</Text>

      {!token ? (
        <View style={styles.errorBox} accessibilityLiveRegion="polite">
          <Text style={styles.errorText}>{t('auth.reset.missingToken')}</Text>
        </View>
      ) : done ? (
        <Text style={styles.body}>{t('auth.reset.success')}</Text>
      ) : (
        <>
          {error ? (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t('auth.reset.password')}</Text>
            <TextInput
              style={[styles.input, passwordFocused && styles.inputFocused]}
              value={password}
              onChangeText={setPassword}
              placeholder={t('auth.reset.passwordPlaceholder')}
              placeholderTextColor={colors.textMuted}
              secureTextEntry={!showPassword}
              autoComplete="password-new"
              textContentType="newPassword"
              accessibilityLabel={t('auth.reset.password')}
              onFocus={() => setPasswordFocused(true)}
              onBlur={() => setPasswordFocused(false)}
            />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t('auth.reset.confirm')}</Text>
            <TextInput
              style={[styles.input, confirmFocused && styles.inputFocused]}
              value={confirm}
              onChangeText={setConfirm}
              placeholder={t('auth.reset.confirmPlaceholder')}
              placeholderTextColor={colors.textMuted}
              secureTextEntry={!showPassword}
              autoComplete="password-new"
              textContentType="newPassword"
              accessibilityLabel={t('auth.reset.confirm')}
              onFocus={() => setConfirmFocused(true)}
              onBlur={() => setConfirmFocused(false)}
            />
          </View>
          <Pressable
            style={styles.checkRow}
            onPress={() => setShowPassword((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: showPassword }}
            accessibilityLabel={t('auth.password.show')}
          >
            <View style={[styles.checkbox, showPassword && styles.checkboxChecked]}>
              {showPassword ? <Text style={styles.checkmark}>✓</Text> : null}
            </View>
            <Text style={styles.checkLabel}>{t('auth.password.show')}</Text>
          </Pressable>
          <GlassButton onPress={handleSubmit} loading={loading} style={styles.cta}>
            {t('auth.reset.submit')}
          </GlassButton>
        </>
      )}

      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        style={styles.back}
        accessibilityLabel={t('auth.reset.back')}
      >
        <Text style={styles.backLabel}>{t('auth.reset.back')}</Text>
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
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.min,
    alignSelf: 'flex-start',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.primaryAccent,
    backgroundColor: glassLight.fieldFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primaryAccent,
  },
  checkmark: {
    color: colors.primaryForeground,
    fontSize: 14,
    fontFamily: fonts.semibold,
    lineHeight: 16,
  },
  checkLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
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
