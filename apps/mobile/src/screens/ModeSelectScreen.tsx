import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GlassPrimaryButton, GlassSecondaryButton } from '../components/GlassPrimaryButton';
import { postModeMobile, type ActiveMode } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { spacing, type as typeScale, colors } from '../theme/tokens';
import { fonts } from '../theme/typography';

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
        <GlassPrimaryButton
          onPress={() => selectMode('Teacher')}
          disabled={loading !== null}
          loading={loading === 'Teacher'}
          accessibilityLabel={t('mode.teacher')}
        >
          {t('mode.teacher')}
        </GlassPrimaryButton>
      ) : null}
      {canParent ? (
        <GlassSecondaryButton
          onPress={() => selectMode('LinkedContact')}
          disabled={loading !== null}
          loading={loading === 'LinkedContact'}
          accessibilityLabel={t('mode.parent')}
        >
          {t('mode.parent')}
        </GlassSecondaryButton>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: spacing.md, justifyContent: 'center' },
  title: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
    textAlign: 'center',
  },
  description: {
    fontSize: typeScale.input,
    lineHeight: 24,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
    textAlign: 'center',
  },
  error: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.errorOnDark,
    textAlign: 'center',
  },
});
