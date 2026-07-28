import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AuthField } from '../components/AuthField';
import { AuthHeroLayout } from '../components/AuthHeroLayout';
import { MailIcon } from '../components/AuthIcons';
import { AuthPasswordField } from '../components/AuthPasswordField';
import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import { loginMobile } from '../lib/api';
import { setSessionToken } from '../lib/session';
import { formStyles } from '../theme/formStyles';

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
    <AuthHeroLayout panelTitle={t('auth.login.title')}>
      {error ? (
        <View style={formStyles.errorBox} accessibilityLiveRegion="polite">
          <Text style={formStyles.errorText}>{error}</Text>
        </View>
      ) : null}

      <AuthField
        icon={<MailIcon />}
        label={t('auth.login.identifier')}
        value={identifier}
        onChangeText={setIdentifier}
        placeholder={t('auth.login.identifierPlaceholder')}
        autoCapitalize="none"
        autoComplete="username"
      />

      <AuthPasswordField
        label={t('auth.login.password')}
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

      <GlassPrimaryButton onPress={handleSubmit} loading={loading}>
        {t('auth.login.submit')}
      </GlassPrimaryButton>
    </AuthHeroLayout>
  );
}
