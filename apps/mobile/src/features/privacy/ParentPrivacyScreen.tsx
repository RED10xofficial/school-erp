import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PurposeState } from '../../api/privacy';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';
import { PrivacyNotice } from './PrivacyNotice';
import { useConsentDecision, useParentPrivacyQuery } from './useParentPrivacy';

const STATUS_TONE = { accepted: 'success', withdrawn: 'warning', none: 'neutral' } as const;

/** F28 — each consent on its own, given and withdrawn with the same button. */
export function ParentPrivacyScreen({
  studentId,
  onBack,
  onOpenMyData,
  onOpenRequests,
}: {
  studentId: string;
  onBack: () => void;
  onOpenMyData: () => void;
  onOpenRequests: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const query = useParentPrivacyQuery(studentId);
  const { busy, error, decide } = useConsentDecision(studentId);
  const view = query.data && !query.data.frozen ? query.data.data : null;

  function withdraw(state: PurposeState) {
    if (state.purpose !== 'core') return void decide(state, false);
    // Only this one closes the app for the whole family, so it alone asks first.
    Alert.alert(t('parent.privacy.stop.title'), t('parent.privacy.stop.body'), [
      { text: t('parent.privacy.cancel'), style: 'cancel' },
      { text: t('parent.privacy.stop.confirm'), style: 'destructive', onPress: () => void decide(state, false) },
    ]);
  }

  return (
    <Screen tabBar={false} onRefresh={() => void query.refetch()}>
      <ScreenHeader title={t('parent.privacy.title')} subtitle={child.display_name} onBack={onBack} />
      <ListGroup inset={false}>
        {query.data?.frozen ? null : (
          <ListRow
            title={t('parent.myData.title')}
            subtitle={t('parent.myData.rowHint')}
            onPress={onOpenMyData}
          />
        )}
        <ListRow
          title={t('parent.dataRequests.title')}
          subtitle={t('parent.dataRequests.rowHint')}
          onPress={onOpenRequests}
        />
      </ListGroup>
      <AsyncState
        loading={query.isPending}
        error={query.isError && !query.data}
        errorMessage={t('parent.privacy.error.load')}
        onRetry={() => void query.refetch()}
        frozen={query.data?.frozen ?? false}
        frozenMessage={t('parent.privacy.frozen')}
      >
        {view ? (
          <View style={styles.stack}>
            {error ? <Notice message={error} /> : null}
            {view.is_primary_guardian ? null : <Notice tone="info" message={t('parent.privacy.readOnly')} />}
            {view.purposes.map((state) => {
              const accepted = state.status === 'accepted';
              const canAllow = !accepted && state.available;
              return (
                <GlassCard key={state.purpose} padding="lg" contentStyle={styles.card}>
                  <Text style={styles.title} accessibilityRole="header">
                    {t(`parent.privacy.purpose.${state.purpose}.title`)}
                  </Text>
                  <StatusPill
                    label={t(`parent.privacy.status.${state.status}`)}
                    tone={STATUS_TONE[state.status]}
                  />
                  <Text style={styles.body}>{t(`parent.privacy.purpose.${state.purpose}.body`)}</Text>
                  {state.recipient ? (
                    <Text style={styles.body}>
                      {t('parent.ai.consent.whereService', {
                        host: state.recipient.host,
                        location: state.recipient.data_location,
                      })}
                    </Text>
                  ) : null}
                  {state.purpose === 'ai' && canAllow ? (
                    <>
                      <Text style={styles.body}>{t('parent.ai.consent.uses')}</Text>
                      <Text style={styles.body}>{t('parent.ai.consent.never')}</Text>
                      <Text style={styles.body}>{t('parent.ai.consent.where')}</Text>
                      <Text style={styles.body}>{t('parent.ai.consent.choice')}</Text>
                    </>
                  ) : null}
                  {state.available ? null : <Text style={styles.body}>{t('parent.ai.off')}</Text>}
                  {view.is_primary_guardian && (accepted || canAllow) ? (
                    <GlassButton
                      size="sm"
                      variant="secondary"
                      onPress={() => (accepted ? withdraw(state) : void decide(state, true))}
                      disabled={busy != null}
                      loading={busy === state.purpose}
                      accessibilityLabel={`${t(accepted ? 'parent.privacy.withdraw' : 'parent.privacy.allow')}: ${t(`parent.privacy.purpose.${state.purpose}.title`)}`}
                    >
                      {t(accepted ? 'parent.privacy.withdraw' : 'parent.privacy.allow')}
                    </GlassButton>
                  ) : null}
                </GlassCard>
              );
            })}
            <PrivacyNotice contact={view.contact} />
          </View>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  stack: { gap: spacing.md },
  card: { gap: spacing.sm },
  title: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
}));
