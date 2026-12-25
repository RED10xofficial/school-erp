import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { createDataRequestMobile, type DataRequestType } from '../../api/data-requests';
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
import { reloadDataRequests, useDataRequests } from './useDataRequests';

const TYPES: DataRequestType[] = ['correction', 'erasure', 'complaint'];
const KNOWN_ERRORS = ['ALREADY_OPEN', 'TOO_MANY_OPEN'];

/** F30 — ask the school to correct or erase data, or raise a complaint. */
export function DataRequestFormScreen({ onBack, onSent }: { onBack: () => void; onSent: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const active = useActiveChild();
  const { data, loading, error: loadFailed, refresh } = useDataRequests();
  const [chosenChild, setChosenChild] = useState<string | null>(
    active.status === 'ready' ? active.child.student_id : null,
  );
  const [type, setType] = useState<DataRequestType>('correction');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const children = data?.children ?? [];
  const child = children.find((c) => c.student_id === chosenChild) ?? children[0];
  const types = TYPES.filter((value) => value !== 'erasure' || child?.can_erase);
  // Switching to a child without the erasure option must not send a hidden choice.
  const chosenType = types.includes(type) ? type : 'correction';

  async function send() {
    if (!child) return;
    if (chosenType !== 'erasure' && !details.trim()) {
      setError(t('parent.dataRequests.error.details'));
      return;
    }
    setSending(true);
    setError(null);
    try {
      const payload = { student_id: child.student_id, type: chosenType, details: details.trim() };
      await callAuthed((token) => createDataRequestMobile(token, payload));
      await reloadDataRequests();
      onSent();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'send';
      setError(t(`parent.dataRequests.error.${code}`));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={t('parent.dataRequests.new')}
        subtitle={children.length === 1 ? child?.name : undefined}
        onBack={onBack}
      />
      <AsyncState
        loading={loading}
        error={loadFailed}
        errorMessage={t('parent.dataRequests.error.load')}
        onRetry={refresh}
        empty={children.length === 0}
        emptyTitle={t('parent.dataRequests.noChild')}
      >
        <View style={styles.stack}>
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
          <Section title={t('parent.dataRequests.what')}>
            {types.map((value) => (
              <ChoiceRow
                key={value}
                label={t(`parent.dataRequests.type.${value}`)}
                hint={t(`parent.dataRequests.typeHint.${value}`)}
                selected={value === chosenType}
                onPress={() => {
                  setType(value);
                  setError(null);
                }}
              />
            ))}
          </Section>
          <TextField
            label={t(`parent.dataRequests.details.${chosenType}`)}
            value={details}
            onChangeText={(text) => {
              setDetails(text);
              setError(null);
            }}
            maxLength={1000}
            multiline
            minHeight={120}
          />
          <Text style={styles.hint}>{t('parent.dataRequests.after')}</Text>
          {error ? <Notice message={error} /> : null}
          <GlassButton onPress={() => void send()} loading={sending}>
            {t('parent.dataRequests.send')}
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
