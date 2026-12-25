import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ClassSyncMark } from '../../ui/brand/ClassSyncMark';
import { EyeIcon, EyeOffIcon, LockIcon, MailIcon } from '../../ui/icons/AuthIcons';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassSurface } from '../../ui/glass/GlassSurface';
import { LiquidGlassSplashBase } from '../../ui/brand/LiquidGlassSplashBase';
import { loginMobile } from '../../api/auth';
import { setSessionToken } from '../../lib/session';
import { colors, glassLight, radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type LoginScreenProps = {
  onSuccess: () => void;
  onForgot: () => void;
  /** F50 — open an account with the slip from school. */
  onJoin: () => void;
  onHelp: () => void;
};

/** Login — desk wash + frosted panel + milky fields (mockup). */
export function LoginScreen({ onSuccess, onForgot, onJoin, onHelp }: LoginScreenProps) {
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [identifierFocused, setIdentifierFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!identifier.trim() || !password) {
      setError(t(identifier.trim() ? 'auth.validation.passwordRequired' : 'auth.validation.identifierRequired'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await loginMobile(identifier.trim(), password);
      if (!result.ok || !result.body.access_token) {
        if (result.status === 0) {
          setError(t('auth.error.network'));
        } else if (result.status === 401 || result.status === 403) {
          setError(
            result.body.error?.code === 'WRONG_CLIENT'
              ? t('auth.error.useOfficeSite')
              : t('auth.error.invalidCredentials'),
          );
        } else {
          setError(t(result.status === 429 ? 'auth.error.tooMany' : 'auth.error.generic'));
        }
        return;
      }
      await setSessionToken(result.body.access_token);
      onSuccess();
    } catch {
      setError(t('auth.error.generic'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <LiquidGlassSplashBase lift="form" showLanguageSwitcher>
      <ClassSyncMark name={t('app.name')} divider />

      {error ? (
        <View style={styles.errorBox} accessibilityLiveRegion="polite">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{t('auth.login.identifier')}</Text>
        <GlassSurface
          material="field"
          borderRadius={16}
          style={[styles.fieldSurface, identifierFocused && styles.fieldFocused]}
        >
          <View style={styles.inputRow}>
            <MailIcon />
            <TextInput
              style={styles.input}
              value={identifier}
              onChangeText={setIdentifier}
              placeholder={t('auth.login.identifierPlaceholder')}
              placeholderTextColor={colors.fieldPlaceholder}
              autoCapitalize="none"
              autoComplete="username"
              keyboardType="email-address"
              textContentType="username"
              accessibilityLabel={t('auth.login.identifier')}
              onFocus={() => setIdentifierFocused(true)}
              onBlur={() => setIdentifierFocused(false)}
            />
          </View>
        </GlassSurface>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{t('auth.login.password')}</Text>
        <GlassSurface
          material="field"
          borderRadius={16}
          style={[styles.fieldSurface, passwordFocused && styles.fieldFocused]}
        >
          <View style={styles.inputRow}>
            <LockIcon />
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder={t('auth.login.passwordPlaceholder')}
              placeholderTextColor={colors.fieldPlaceholder}
              secureTextEntry={!showPassword}
              autoComplete="password"
              textContentType="password"
              accessibilityLabel={t('auth.login.password')}
              onFocus={() => setPasswordFocused(true)}
              onBlur={() => setPasswordFocused(false)}
            />
            <Pressable
              onPress={() => setShowPassword((v) => !v)}
              style={styles.eyeHit}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? t('auth.password.hide') : t('auth.password.show')}
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              <Text style={styles.showHint}>{t('auth.password.showShort')}</Text>
            </Pressable>
          </View>
        </GlassSurface>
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

      <Pressable
        onPress={onForgot}
        accessibilityRole="button"
        style={styles.forgot}
        accessibilityLabel={t('auth.login.forgot')}
      >
        <Text style={styles.forgotLabel}>{t('auth.login.forgot')}</Text>
      </Pressable>

      <GlassButton onPress={handleSubmit} loading={loading} style={styles.cta}>
        {t('auth.login.submit')}
      </GlassButton>

      <GlassButton variant="secondary" onPress={onJoin} disabled={loading}>
        {t('join.cta')}
      </GlassButton>

      <Pressable onPress={onHelp} accessibilityRole="button" style={styles.help}>
        <Text style={styles.forgotLabel}>{t('help.title')}</Text>
      </Pressable>
    </LiquidGlassSplashBase>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    alignSelf: 'stretch',
    gap: 6,
  },
  label: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  fieldSurface: {
    minHeight: 48,
  },
  fieldFocused: {
    borderWidth: glassLight.focusRingWidth,
    borderColor: colors.primaryAccent,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    paddingVertical: 12,
  },
  eyeHit: {
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
  },
  showHint: {
    fontSize: 13,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.min,
    alignSelf: 'flex-start',
    marginTop: -4,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: colors.primaryBrand,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primaryBrand,
  },
  checkmark: {
    color: colors.primaryForeground,
    fontSize: 12,
    fontFamily: fonts.semibold,
    lineHeight: 14,
  },
  checkLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.primaryBrand,
  },
  cta: {
    width: '100%',
    marginTop: spacing.sm,
  },
  forgot: {
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginTop: -8,
  },
  forgotLabel: {
    color: colors.primaryBrand,
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    textDecorationLine: 'underline',
  },
  help: {
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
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
