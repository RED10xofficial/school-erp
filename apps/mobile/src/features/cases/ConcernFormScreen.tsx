import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CONCERN_TOPICS, sendConcernMobile, type ConcernTopic } from '../../api/cases';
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
import { reloadCases, useCases } from './useCases';

/** F46 — a concern to the school office, or only to the principal. */
export function ConcernFormScreen({ onBack, onSent }: { onBack: () => void; onSent: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const active = useActiveChild();
  const { data, loading, error: loadFailed, refresh } = useCases('parent');
  const [chosenChild, setChosenChild] = useState<string | null>(
    active.status === 'ready' ? active.child.student_id : null,
  );
  const [topic, setTopic] = useState<ConcernTopic | null>(null);
  const [serious, setSerious] = useState(false);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const children = data?.children ?? [];
  const child = children.find((c) => c.student_id === chosenChild) ?? children[0];

  async function send() {
    if (!child) return;
    if (!topic) return setError(t('cases.error.topic'));
    if (!details.trim()) return setError(t('cases.error.details'));
    setSending(true);
    setError(null);
    try {
      const input = { student_id: child.student_id, topic, details: details.trim(), serious };
      await callAuthed((token) => sendConcernMobile(token, input));
      await reloadCases('parent');
      onSent();
    } catch (e) {
      setError(t(e instanceof ApiError && e.code === 'TOO_MANY_OPEN' ? 'cases.error.TOO_MANY_OPEN' : 'cases.error.send'));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={t('cases.new.title')}
        subtitle={children.length === 1 ? child?.name : undefined}
        onBack={onBack}
      />
      <AsyncState
        loading={loading}
        error={loadFailed}
        errorMessage={t('cases.error.load')}
        onRetry={refresh}
        empty={children.length === 0}
        emptyTitle={t('parent.dataRequests.noChild')}
      >
        <View style={styles.stack}>
          <Notice tone="warning" message={t('cases.danger')} />
          {children.length > 1 ? (
            <Section title={t('parent.dataRequests.child')}>
              {children.map((c) => (
                <ChoiceRow
                  key={c.student_id}
                  label={c.name}
                  selected={c.student_id === child?.student_id}
                  onPress={() => setChosenChild(c.student_id)}
                />
              ))}
            </Section>
          ) : null}
          <Section title={t('cases.new.topic')} footnote={t('cases.new.dataHint')}>
            {CONCERN_TOPICS.map((value) => (
              <ChoiceRow
                key={value}
                label={t(`cases.topic.concern.${value}`)}
                selected={value === topic}
                onPress={() => {
                  setTopic(value);
                  setError(null);
                }}
              />
            ))}
          </Section>
          <TextField
            label={t('cases.new.details')}
            value={details}
            onChangeText={(text) => {
              setDetails(text);
              setError(null);
            }}
            maxLength={1000}
            multiline
            minHeight={120}
          />
          <Section title={t('cases.new.reader')}>
            <ChoiceRow
              label={t('cases.new.office')}
              hint={t('cases.new.officeHint')}
              selected={!serious}
              onPress={() => setSerious(false)}
            />
            <ChoiceRow
              label={t('cases.new.principal')}
              hint={t(data?.has_principal ? 'cases.new.principalHint' : 'cases.new.noPrincipalHint')}
              selected={serious}
              onPress={() => setSerious(true)}
            />
          </Section>
          <Text style={styles.hint}>{t('cases.new.private')}</Text>
          {error ? <Notice message={error} /> : null}
          <GlassButton onPress={() => void send()} loading={sending}>
            {t('cases.new.send')}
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
