import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { askCertificateMobile, type CertificateType } from '../../api/certificates';
import { ApiError, callAuthed } from '../../api/http';
import { useActiveChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { ChoiceRow } from '../../ui/form/ChoiceRow';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { reloadCertificates, useCertificates } from './useCertificates';

const KNOWN_ERRORS = ['ALREADY_OPEN', 'TOO_MANY_OPEN'];

/** F42 — ask the school for a certificate. */
export function CertificateFormScreen({ onBack, onSent }: { onBack: () => void; onSent: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const active = useActiveChild();
  const { data, loading, error: loadFailed, refresh } = useCertificates();
  const [chosenChild, setChosenChild] = useState<string | null>(
    active.status === 'ready' ? active.child.student_id : null,
  );
  const [type, setType] = useState<CertificateType | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [purpose, setPurpose] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const children = data?.children ?? [];
  const child = children.find((c) => c.student_id === chosenChild) ?? children[0];
  const types = child?.types ?? [];
  // Another child may have fewer choices; a hidden one must not be sent.
  const chosenType = type && types.includes(type) ? type : types[0];
  const feeYear = chosenType === 'fee' ? (year ?? data?.fee_years[0] ?? null) : null;

  async function send() {
    if (!child || !chosenType) return;
    setSending(true);
    setError(null);
    try {
      const payload = { student_id: child.student_id, type: chosenType, purpose: purpose.trim(), fee_year: feeYear };
      await callAuthed((token) => askCertificateMobile(token, payload));
      await reloadCertificates();
      onSent();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'send';
      setError(t(`parent.certificates.error.${code}`));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={t('parent.certificates.new')}
        subtitle={children.length === 1 ? child?.name : undefined}
        onBack={onBack}
      />
      <AsyncState
        loading={loading}
        error={loadFailed}
        errorMessage={t('parent.certificates.error.load')}
        onRetry={refresh}
        empty={children.length === 0}
        emptyTitle={t('parent.certificates.noChild')}
      >
        <View style={styles.stack}>
          {children.length > 1 ? (
            <Section title={t('parent.certificates.child')}>
              {children.map((c) => (
                <ChoiceRow
                  key={c.student_id}
                  label={c.name}
                  selected={c.student_id === child?.student_id}
                  onPress={() => (setChosenChild(c.student_id), setError(null))}
                />
              ))}
            </Section>
          ) : null}
          <Section title={t('parent.certificates.which')}>
            {types.map((value) => (
              <ChoiceRow
                key={value}
                label={t(`certificates.type.${value}`)}
                hint={t(`parent.certificates.hint.${value}`)}
                selected={value === chosenType}
                onPress={() => (setType(value), setError(null))}
              />
            ))}
          </Section>
          {chosenType === 'fee' ? (
            <Section title={t('certificates.feeYear')}>
              {data?.fee_years.map((value) => (
                <ChoiceRow
                  key={value}
                  label={value}
                  selected={value === feeYear}
                  onPress={() => (setYear(value), setError(null))}
                />
              ))}
            </Section>
          ) : null}
          <TextField
            label={t('parent.certificates.purpose')}
            hint={t('parent.certificates.purposeHint')}
            value={purpose}
            onChangeText={setPurpose}
            maxLength={200}
          />
          <Text style={styles.hint}>{t('parent.certificates.after')}</Text>
          {error ? <Notice message={error} /> : null}
          <GlassButton onPress={() => void send()} loading={sending}>
            {t('parent.certificates.send')}
          </GlassButton>
        </View>
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  stack: { gap: spacing.lg },
  hint: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
