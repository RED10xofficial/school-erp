import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { joinMobile, type MeUser } from '../../api/auth';
import { showJoinCode } from '../../lib/join-code';
import { setSessionToken } from '../../lib/session';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { LanguageSwitcher } from '../../ui/brand/LanguageSwitcher';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

type JoinScreenProps = {
  /** From the QR code; empty when the guardian types it. */
  code: string;
  onScan: () => void;
  onBack: () => void;
  onDone: () => void;
};

/** F50 — a guardian opens their account with the slip from school and chooses a password. */
export function JoinScreen({ code: scanned, onScan, onBack, onDone }: JoinScreenProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [code, setCode] = useState(showJoinCode(scanned));
  const [answer, setAnswer] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState<MeUser | null>(null);

  async function submit() {
    if (!code.trim() || !answer.trim() || password.length < 8) {
      setError(t(password && password.length < 8 ? 'auth.validation.passwordMin' : 'join.error.fields'));
      return;
    }
    setBusy(true);
    setError(null);
    const { ok, status, body } = await joinMobile(code.trim(), answer.trim(), password);
    if (ok && body.access_token && body.user) {
      // Kept at once: the code is used up, so a closed app must not lose the sign-in.
      await setSessionToken(body.access_token).catch(() => {});
      setJoined(body.user);
    } else if (body.error?.code === 'JOIN_CODE_INVALID') setError(t('join.error.invalid'));
    else if (body.error?.code === 'JOIN_ANSWER_WRONG') {
      const { left = 0 } = body.error;
      setError(left > 0 ? t('join.error.answer', { left }) : t('join.error.blocked'));
    } else setError(t(status === 0 ? 'auth.error.network' : status === 429 ? 'auth.error.tooMany' : 'auth.error.generic'));
    setBusy(false);
  }

  if (joined) {
    return (
      <Screen tabBar={false}>
        <ScreenHeader title={t('join.done.title')} />
        <GlassCard padding="lg" contentStyle={styles.form}>
          <Text style={styles.body}>{t('join.done.body')}</Text>
          <Text style={styles.name} selectable>
            {joined.email}
          </Text>
          {joined.phone ? <Text style={styles.body}>{t('join.done.or', { phone: joined.phone })}</Text> : null}
        </GlassCard>
        <GlassButton onPress={onDone}>{t('join.done.open')}</GlassButton>
      </Screen>
    );
  }

  return (
    <Screen tabBar={false}>
      <View style={styles.language}>
        <LanguageSwitcher />
      </View>
      <ScreenHeader title={t('join.title')} onBack={onBack} />
      <Text style={styles.body}>{t('join.intro')}</Text>
      <GlassButton variant={code ? 'secondary' : 'primary'} onPress={onScan} disabled={busy}>
        {t('join.scan')}
      </GlassButton>
      <GlassCard padding="lg" contentStyle={styles.form}>
        <TextField
          label={t('join.code')}
          value={code}
          onChangeText={setCode}
          placeholder="ABCDE-23456"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={20}
        />
        <TextField
          label={t('join.answer')}
          hint={t('join.answerHint')}
          value={answer}
          onChangeText={setAnswer}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="numbers-and-punctuation"
          maxLength={40}
        />
        <TextField
          label={t('join.password')}
          hint={t('join.passwordHint')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          // No "strong password" offer: the phone would save it without an email or phone.
          autoComplete="off"
          textContentType="none"
        />
        <GlassButton variant="ghost" size="sm" onPress={() => setShowPassword((shown) => !shown)}>
          {t(showPassword ? 'auth.password.hide' : 'auth.password.show')}
        </GlassButton>
      </GlassCard>
      {error ? <Notice message={error} /> : null}
      <GlassButton onPress={() => void submit()} loading={busy}>
        {t('join.submit')}
      </GlassButton>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  language: { alignItems: 'flex-end' },
  form: { gap: spacing.md },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  name: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
}));
