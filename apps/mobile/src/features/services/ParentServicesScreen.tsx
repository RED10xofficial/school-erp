import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatInr } from '../../api/fees';
import { callConsentedList } from '../../api/http';
import { invalidateParentData } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { listLinkedContactServicesMobile, optInLinkedContactServiceMobile } from '../../api/services';
import type { LinkedContactServiceOffer } from '../../api/services';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { getSessionToken } from '../../lib/session';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { tactileSuccess } from '../../theme/tactile';
import { radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassToast, type GlassToastPayload } from '../../ui/GlassToast';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

type ParentServicesScreenProps = {
  studentId: string;
  onBack?: () => void;
};

function stateLabelKey(state: LinkedContactServiceOffer['child_state']): string {
  if (state === 'enrolled') return 'parent.services.state.enrolled';
  if (state === 'waitlisted') return 'parent.services.state.waitlisted';
  return 'parent.services.state.none';
}

export function ParentServicesScreen({
  studentId,
  onBack,
}: ParentServicesScreenProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<GlassToastPayload | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.services(studentId),
    queryFn: () => callConsentedList<LinkedContactServiceOffer>(listLinkedContactServicesMobile),
  });

  const items = data?.items ?? [];
  const frozen = data?.frozen ?? false;

  async function handleOptIn(row: LinkedContactServiceOffer) {
    if (row.child_state !== 'none' || row.status !== 'open') return;
    setActionError(null);
    setBusyId(row.id);
    const token = await getSessionToken();
    if (!token) {
      setBusyId(null);
      return;
    }
    const result = await optInLinkedContactServiceMobile(token, row.id);
    setBusyId(null);
    if (!result.ok) {
      if (result.status === 409) {
        setActionError(t('parent.services.error.conflict'));
      } else if (result.status === 403) {
        setActionError(t('parent.services.error.closed'));
      } else {
        setActionError(t('parent.services.error.optIn'));
      }
      return;
    }
    const body = result.body as {
      outcome: 'enrolled' | 'waitlisted';
      waitlist_position?: number | null;
    };
    await invalidateParentData(studentId);
    void tactileSuccess();
    setToast({
      title: t('parent.services.optInSuccess.title'),
      message:
        body.outcome === 'enrolled'
          ? t('parent.services.optInSuccess.enrolled')
          : t('parent.services.optInSuccess.waitlisted', {
              position: body.waitlist_position ?? row.waitlist_count + 1,
            }),
      variant: body.outcome === 'enrolled' ? 'success' : 'waitlist',
    });
  }

  return (
    <View style={styles.root}>
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <ScreenHeader title={t('parent.services.title')} onBack={onBack} />
        {actionError ? <Notice message={actionError} /> : null}
        <AsyncState
          loading={loading}
          error={error}
          errorMessage={t('parent.services.error.load')}
          onRetry={refresh}
          frozen={frozen}
          frozenMessage={t('parent.services.frozen')}
          empty={items.length === 0}
          emptyTitle={t('parent.services.empty')}
        >
          <View style={styles.list}>
            {items.map((row) => {
              const canOptIn = row.child_state === 'none' && row.status === 'open';
              const showWaitlistOnly = row.status === 'open' && row.seats_remaining === 0;
              return (
                <GlassCard key={row.id} padding="md" contentStyle={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>{row.title}</Text>
                    <View style={[styles.stateBadge, styles[row.child_state]]}>
                      <Text style={[styles.stateText, styles[`${row.child_state}Text`]]}>
                        {row.child_state === 'waitlisted' && row.waitlist_position
                          ? t('parent.services.state.waitlistedPosition', {
                              position: row.waitlist_position,
                            })
                          : t(stateLabelKey(row.child_state))}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.details}>
                    {row.description ? <Text style={styles.cardBody}>{row.description}</Text> : null}
                    {row.fee_amount_paise ? (
                      <Text style={styles.cardMeta}>
                        {t('parent.services.fee', { amount: formatInr(row.fee_amount_paise) })}
                      </Text>
                    ) : null}
                    <Text style={styles.cardMeta}>
                      {row.status === 'closed'
                        ? t('parent.services.closed')
                        : showWaitlistOnly
                          ? t('parent.services.waitlistOnly')
                          : t('parent.services.seatsRemaining', { count: row.seats_remaining })}
                    </Text>
                  </View>
                  {canOptIn ? (
                    <GlassButton
                      loading={busyId === row.id}
                      disabled={busyId !== null && busyId !== row.id}
                      onPress={() => void handleOptIn(row)}
                    >
                      {showWaitlistOnly
                        ? t('parent.services.joinWaitlist')
                        : t('parent.services.optIn')}
                    </GlassButton>
                  ) : null}
                </GlassCard>
              );
            })}
          </View>
        </AsyncState>
      </Screen>
      <GlassToast toast={toast} onDismiss={dismissToast} />
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  root: { flex: 1 },
  list: { gap: spacing.md },
  card: { gap: spacing.md },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardTitle: {
    flex: 1,
    fontSize: typeScale.headline,
    lineHeight: 23,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  details: { gap: 4 },
  cardBody: {
    fontSize: typeScale.body,
    lineHeight: 22,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  cardMeta: {
    fontSize: typeScale.link,
    lineHeight: 20,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  stateBadge: { borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 4 },
  stateText: { fontSize: typeScale.caption, fontFamily: fonts.semibold },
  enrolled: { backgroundColor: colors.successMuted },
  enrolledText: { color: colors.successText },
  waitlisted: { backgroundColor: colors.warningMuted },
  waitlistedText: { color: colors.warningText },
  none: { backgroundColor: glass.fieldFill },
  noneText: { color: colors.textMuted },
}));
