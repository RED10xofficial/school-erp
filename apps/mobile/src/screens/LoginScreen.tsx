import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AuthField } from '../components/AuthField';
import { AuthHeroLayout } from '../components/AuthHeroLayout';
import { MailIcon } from '../components/AuthIcons';
import { AuthPasswordField } from '../components/AuthPasswordField';
import { loginMobile } from '../lib/api';
import { setSessionToken } from '../lib/session';
import { formStyles } from '../theme/formStyles';
import { colors } from '../theme/tokens';

type LoginScreenProps = {
  onSuccess: () => void;
  onForgot: () => void;
};

export function LoginScreen({ onSuccess, onForgot }: LoginScreenProps) {
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setLoading(true);
    setError(null);
    try {
      const result = await loginMobile(identifier.trim(), password);
      if (!result.ok || !result.body.access_token) {
        if (result.status === 0) {
          setError(result.body.error?.message ?? t('auth.error.network'));
        } else if (result.status === 401 || result.status === 403) {
          setError(
            result.body.error?.code === 'WRONG_CLIENT'
              ? t('auth.error.useMobileApp')
              : t('auth.error.invalidCredentials'),
          );
        } else {
          setError(result.body.error?.message ?? t('auth.error.generic'));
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
    <AuthHeroLayout
      heroTitle={t('auth.mobile.login.hero')}
      panelTitle={t('auth.login.title')}
    >
      {error ? (
        <View style={formStyles.errorBox} accessibilityLiveRegion="polite">
          <Text style={formStyles.errorText}>{error}</Text>
        </View>
      ) : null}

      <AuthField
        icon={<MailIcon />}
        value={identifier}
        onChangeText={setIdentifier}
        placeholder={t('auth.login.mobileIdentifierPlaceholder')}
        autoCapitalize="none"
        autoComplete="username"
        accessibilityLabel={t('auth.login.identifier')}
      />

      <AuthPasswordField
        value={password}
        onChangeText={setPassword}
        placeholder={t('auth.login.passwordPlaceholder')}
        autoComplete="password"
      />

      <View style={formStyles.forgotRow}>
        <Pressable onPress={onForgot} accessibilityRole="button" style={formStyles.textLink}>
          <Text style={formStyles.textLinkLabel}>{t('auth.login.forgot')}</Text>
        </Pressable>
      </View>

      <Pressable
        style={[formStyles.primaryButton, loading ? formStyles.primaryButtonDisabled : null]}
        onPress={handleSubmit}
        disabled={loading}
        accessibilityRole="button"
      >
        {loading ? (
          <ActivityIndicator color={colors.primaryForeground} />
        ) : (
          <Text style={formStyles.primaryButtonText}>{t('auth.login.submit')}</Text>
        )}
      </Pressable>
    </AuthHeroLayout>
  );
}
