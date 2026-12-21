import { useCallback, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassToast, type GlassToastPayload } from '../../ui/GlassToast';
import { SkeletonList } from '../../ui/SkeletonBlock';
import { listLinkedContactServicesMobile, optInLinkedContactServiceMobile } from '../../api/services';
import type { LinkedContactServiceOffer } from '../../api/services';
import { formatInr } from '../../api/fees';


import { invalidateParentData } from '../../api/query-client';
import { callConsentedList } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { tactileSuccess } from '../../theme/tactile';
import { colors, glass, radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';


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
  const insets = useSafeAreaInsets();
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
      <GlassToast toast={toast} onDismiss={dismissToast} />
      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('parent.services.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('parent.services.back')}</Text>
        </GlassPressable>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{t('parent.services.title')}</Text>

          {(error || actionError) ? (
            <GlassCard style={styles.banner}>
              <Text style={styles.errorText}>{error ? t('parent.services.error.load') : actionError}</Text>
            </GlassCard>
          ) : null}

          {loading ? (
            <SkeletonList count={3} />
          ) : frozen ? (
            <GlassCard style={styles.banner}>
              <Text style={styles.warningText}>{t('parent.services.frozen')}</Text>
            </GlassCard>
          ) : items.length === 0 ? (
            <Text style={styles.empty}>{t('parent.services.empty')}</Text>
          ) : (
            items.map((row) => {
              const canOptIn = row.child_state === 'none' && row.status === 'open';
              const showWaitlistOnly = row.status === 'open' && row.seats_remaining === 0;
              return (
                <GlassCard key={row.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>{row.title}</Text>
                    <View style={[styles.stateBadge, badgeStyle(row.child_state)]}>
                      <Text style={[styles.stateText, badgeTextStyle(row.child_state)]}>
                        {row.child_state === 'waitlisted' && row.waitlist_position
                          ? t('parent.services.state.waitlistedPosition', {
                              position: row.waitlist_position,
                            })
                          : t(stateLabelKey(row.child_state))}
                      </Text>
                    </View>
                  </View>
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
                        : t('parent.services.seatsRemaining', {
                            count: row.seats_remaining,
                          })}
                  </Text>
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
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function badgeStyle(state: LinkedContactServiceOffer['child_state']) {
  if (state === 'enrolled') return styles.badgeEnrolled;
  if (state === 'waitlisted') return styles.badgeWaitlisted;
  return styles.badgeNone;
}

function badgeTextStyle(state: LinkedContactServiceOffer['child_state']) {
  if (state === 'enrolled') return { color: colors.success };
  if (state === 'waitlisted') return { color: colors.warning };
  return { color: colors.textMuted };
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  stack: { gap: spacing.md },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  backLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  banner: { padding: spacing.md },
  card: { padding: spacing.lg, gap: spacing.sm },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  cardBody: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
    lineHeight: 22,
  },
  cardMeta: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  stateBadge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  badgeEnrolled: { backgroundColor: colors.successMuted },
  badgeWaitlisted: { backgroundColor: colors.warningMuted },
  badgeNone: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  stateText: {
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
  },
  empty: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  errorText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
  warningText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warning,
    textAlign: 'center',
  },
});
