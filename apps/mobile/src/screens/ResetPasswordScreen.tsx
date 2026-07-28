import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AuthHeroLayout } from '../components/AuthHeroLayout';
import { AuthPasswordField } from '../components/AuthPasswordField';
import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import { resetPasswordMobile } from '../lib/api';
import { formStyles } from '../theme/formStyles';
import { type as typeScale, colors } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ResetPasswordScreenProps = {
  token: string;
  onBack: () => void;
};

export function ResetPasswordScreen({ token, onBack }: ResetPasswordScreenProps) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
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
          result.status === 422
            ? t('auth.error.resetInvalid')
            : result.body.error?.message ?? t('auth.error.generic'),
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
    <AuthHeroLayout panelTitle={t('auth.reset.title')}>
      {!token ? (
        <View style={formStyles.errorBox}>
          <Text style={formStyles.errorText}>{t('auth.reset.missingToken')}</Text>
        </View>
      ) : done ? (
        <Text style={styles.body}>{t('auth.reset.success')}</Text>
      ) : (
        <>
          {error ? (
            <View style={formStyles.errorBox}>
              <Text style={formStyles.errorText}>{error}</Text>
            </View>
          ) : null}
          <AuthPasswordField
            label={t('auth.reset.password')}
            value={password}
            onChangeText={setPassword}
            placeholder={t('auth.reset.passwordPlaceholder')}
            autoComplete="password-new"
          />
          <AuthPasswordField
            label={t('auth.reset.confirm')}
            value={confirm}
            onChangeText={setConfirm}
            placeholder={t('auth.reset.confirmPlaceholder')}
            autoComplete="password-new"
          />
          <GlassPrimaryButton onPress={handleSubmit} loading={loading}>
            {t('auth.reset.submit')}
          </GlassPrimaryButton>
        </>
      )}
      <Pressable onPress={onBack} accessibilityRole="button" style={formStyles.textLink}>
        <Text style={formStyles.textLinkLabel}>{t('auth.reset.back')}</Text>
      </Pressable>
    </AuthHeroLayout>
  );
}

const styles = StyleSheet.create({
  body: {
    fontSize: typeScale.input,
    lineHeight: 24,
    fontFamily: fonts.regular,
    color: colors.profileSheetText,
    textAlign: 'center',
  },
});
