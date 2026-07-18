import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { postModeMobile, type ActiveMode } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { formStyles } from '../theme/formStyles';
import { colors, spacing, type as typeScale } from '../theme/tokens';

type ModeSelectScreenProps = {
  availableModes: ActiveMode[];
  onSuccess: () => void;
};

export function ModeSelectScreen({ availableModes, onSuccess }: ModeSelectScreenProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState<'Teacher' | 'LinkedContact' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canTeacher = availableModes.includes('Teacher');
  const canParent = availableModes.includes('LinkedContact');

  async function selectMode(mode: 'Teacher' | 'LinkedContact') {
    setLoading(mode);
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('auth.error.generic'));
      setLoading(null);
      return;
    }
    try {
      const result = await postModeMobile(token, mode);
      if (!result.ok) {
        setError(result.body.error?.message ?? t('auth.error.generic'));
        return;
      }
      onSuccess();
    } catch {
      setError(t('auth.error.generic'));
    } finally {
      setLoading(null);
    }
  }

  return (
    <View style={styles.body}>
      <Text style={styles.title}>{t('mode.select.title')}</Text>
      <Text style={styles.description}>{t('mode.select.description')}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {canTeacher ? (
        <Pressable
          style={[formStyles.primaryButton, loading === 'Teacher' && formStyles.primaryButtonDisabled]}
          disabled={loading !== null}
          onPress={() => selectMode('Teacher')}
          accessibilityRole="button"
          accessibilityLabel={t('mode.teacher')}
        >
          {loading === 'Teacher' ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <Text style={formStyles.primaryButtonText}>{t('mode.teacher')}</Text>
          )}
        </Pressable>
      ) : null}
      {canParent ? (
        <Pressable
          style={[
            formStyles.secondaryButton,
            loading === 'LinkedContact' && formStyles.primaryButtonDisabled,
          ]}
          disabled={loading !== null}
          onPress={() => selectMode('LinkedContact')}
          accessibilityRole="button"
          accessibilityLabel={t('mode.parent')}
        >
          {loading === 'LinkedContact' ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={formStyles.secondaryButtonText}>{t('mode.parent')}</Text>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: spacing.md, justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '600', color: colors.text, textAlign: 'center' },
  description: {
    fontSize: typeScale.input,
    lineHeight: 24,
    color: colors.textMuted,
    textAlign: 'center',
  },
  error: { fontSize: typeScale.link, color: colors.error, textAlign: 'center' },
});
