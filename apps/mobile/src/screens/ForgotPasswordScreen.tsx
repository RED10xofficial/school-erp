import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AuthField } from '../components/AuthField';
import { AuthHeroLayout } from '../components/AuthHeroLayout';
import { MailIcon } from '../components/AuthIcons';
import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import { forgotPasswordMobile } from '../lib/api';
import { formStyles } from '../theme/formStyles';
import { type as typeScale, colors } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ForgotPasswordScreenProps = {
  onBack: () => void;
};

export function ForgotPasswordScreen({ onBack }: ForgotPasswordScreenProps) {
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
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
    <AuthHeroLayout panelTitle={t('auth.forgot.title')}>
      {sent ? (
        <Text style={styles.body}>{t('auth.forgot.success')}</Text>
      ) : (
        <>
          {error ? (
            <View style={formStyles.errorBox}>
              <Text style={formStyles.errorText}>{error}</Text>
            </View>
          ) : null}
          <AuthField
            icon={<MailIcon />}
            label={t('auth.forgot.identifier')}
            value={identifier}
            onChangeText={setIdentifier}
            placeholder={t('auth.forgot.identifierPlaceholder')}
            autoCapitalize="none"
          />
          <GlassPrimaryButton onPress={handleSubmit} loading={loading}>
            {t('auth.forgot.submit')}
          </GlassPrimaryButton>
        </>
      )}
      <Pressable onPress={onBack} accessibilityRole="button" style={formStyles.textLink}>
        <Text style={formStyles.textLinkLabel}>{t('auth.forgot.back')}</Text>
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
