import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { REPORT_REASONS, reportMessageMobile, type ReportReason } from '../../api/cases';
import type { ChatMessage } from '../../api/chat';
import { ApiError, callAuthed } from '../../api/http';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { ChoiceRow } from '../../ui/form/ChoiceRow';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { reloadCases, type CasesRole } from './useCases';

const KNOWN_ERRORS = ['ALREADY_REPORTED', 'TOO_MANY_OPEN'];

type Props = { role: CasesRole; message: ChatMessage; onBack: () => void; onSent: () => void };

/** F46 — report one chat message to the school. */
export function ReportMessageScreen({ role, message, onBack, onSent }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!reason) return setError(t('cases.error.topic'));
    setSending(true);
    setError(null);
    try {
      await callAuthed((token) => reportMessageMobile(token, message, { reason, note: note.trim() }));
      void reloadCases(role);
      onSent();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'send';
      setError(t(`cases.error.${code}`));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('cases.report.title')} onBack={onBack} />
      <View style={styles.stack}>
        <GlassCard padding="lg">
          <Text style={styles.body}>
            {message.body || message.files?.map((file) => file.name).join(', ')}
          </Text>
        </GlassCard>
        <Section title={t('cases.report.why')}>
          {REPORT_REASONS.map((value) => (
            <ChoiceRow
              key={value}
              label={t(`cases.topic.report.${value}`)}
              hint={value === 'unsafe' ? t('cases.report.unsafeHint') : undefined}
              selected={value === reason}
              onPress={() => {
                setReason(value);
                setError(null);
              }}
            />
          ))}
        </Section>
        {reason === 'unsafe' ? <Notice tone="warning" message={t('cases.danger')} /> : null}
        <TextField
          label={t('cases.report.note')}
          value={note}
          onChangeText={setNote}
          maxLength={1000}
          multiline
          minHeight={96}
        />
        <Text style={styles.hint}>{t('cases.report.shares')}</Text>
        {error ? <Notice message={error} /> : null}
        <GlassButton onPress={() => void send()} loading={sending}>
          {t('cases.report.send')}
        </GlassButton>
      </View>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  stack: { gap: spacing.lg },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  hint: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
