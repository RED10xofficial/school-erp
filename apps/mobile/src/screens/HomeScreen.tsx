import { useState } from 'react';

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTranslation } from 'react-i18next';

import { WrongModeBanner } from '../components/WrongModeBanner';

import { postModeMobile, type MeUser } from '../lib/api';

import { deepLinkRequiresModeSwitch } from '../lib/deep-link-guard';

import { getSessionToken } from '../lib/session';

import { formStyles } from '../theme/formStyles';

import { colors, radius, spacing, type as typeScale } from '../theme/tokens';



type HomeScreenProps = {

  user: MeUser;

  onLogout: () => void;

  /** ponytail: F5+ push/deep-link handler sets this when target is LinkedContact */

  pendingParentDeepLink?: boolean;

  onModeChanged?: () => void;

};



export function HomeScreen({

  user,

  onLogout,

  pendingParentDeepLink = false,

  onModeChanged,

}: HomeScreenProps) {

  const { t } = useTranslation();

  const [switching, setSwitching] = useState(false);

  const [error, setError] = useState<string | null>(null);



  const showWrongModeBanner =

    pendingParentDeepLink && deepLinkRequiresModeSwitch(user.active_mode, 'LinkedContact');



  async function switchToParentMode() {

    setSwitching(true);

    setError(null);

    const token = await getSessionToken();

    if (!token) {

      setError(t('auth.error.generic'));

      setSwitching(false);

      return;

    }

    try {

      const result = await postModeMobile(token, 'LinkedContact');

      if (!result.ok) {

        setError(result.body.error?.message ?? t('auth.error.generic'));

        return;

      }

      onModeChanged?.();

    } catch {

      setError(t('auth.error.generic'));

    } finally {

      setSwitching(false);

    }

  }



  return (

    <View style={styles.body}>

      {showWrongModeBanner ? (

        <WrongModeBanner onSwitchMode={() => void switchToParentMode()} />

      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.card}>

        <Text style={styles.cardText}>

          {t('foundation.ready')} — {user.display_name}

        </Text>

        <Text style={styles.meta}>{user.email}</Text>

        {user.active_mode ? (

          <Text style={styles.meta}>

            {t('mode.active')}:{' '}

            {user.active_mode === 'LinkedContact' ? t('mode.parent') : user.active_mode}

          </Text>

        ) : null}

      </View>

      <Pressable

        style={[formStyles.secondaryButton, switching && formStyles.primaryButtonDisabled]}

        onPress={onLogout}

        disabled={switching}

        accessibilityRole="button"

      >

        <Text style={formStyles.secondaryButtonText}>{t('auth.logout')}</Text>

      </Pressable>

    </View>

  );

}



const styles = StyleSheet.create({

  body: { flex: 1, padding: spacing.md, gap: spacing.md },

  card: {

    backgroundColor: colors.surfaceElevated,

    borderRadius: radius.lg,

    borderWidth: 1,

    borderColor: colors.border,

    padding: spacing.lg,

  },

  cardText: { fontSize: typeScale.input, lineHeight: 24, color: colors.text },

  meta: { fontSize: typeScale.link, color: colors.textMuted, marginTop: spacing.sm },

  error: { fontSize: typeScale.link, color: colors.error, textAlign: 'center' },

});

