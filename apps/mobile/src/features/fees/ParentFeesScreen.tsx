import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  confirmFeeCheckoutMobile,
  formatInr,
  listParentFeesMobile,
  startFeeCheckoutMobile,
  type CheckoutOrder,
  type CheckoutResult,
  type FeeDueStatus,
  type ParentFeeDue,
  type ParentFeesPage,
} from '../../api/fees';
import { callConsented } from '../../api/http';
import { invalidateParentData } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { getSessionToken } from '../../lib/session';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { tactileSuccess } from '../../theme/tactile';
import type { Tone } from '../../theme/tones';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassToast, type GlassToastPayload } from '../../ui/GlassToast';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { FeesTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';
import { DummyCheckoutSheet } from './DummyCheckoutSheet';
import { FeePaymentRow } from './FeePaymentRow';

type ParentFeesScreenProps = { studentId: string; onBack?: () => void };

const STATUS_TONE: Record<FeeDueStatus, Tone> = {
  open: 'danger',
  partial: 'warning',
  paid: 'success',
  cancelled: 'neutral',
};

type Checkout = { due: ParentFeeDue; order: CheckoutOrder };

/**
 * F14 — what the school says this child owes, and paying it. Every active guardian sees the
 * same dues (AC 1). Online payment goes through the dummy checkout until Razorpay is connected.
 */
export function ParentFeesScreen({ studentId, onBack }: ParentFeesScreenProps) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [busyDueId, setBusyDueId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'danger' | 'warning' | 'info'; message: string } | null>(null);
  const [toast, setToast] = useState<GlassToastPayload | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.fees(studentId),
    queryFn: () => callConsented<ParentFeesPage>(listParentFeesMobile),
  });

  const frozen = data?.frozen ?? false;
  const page = data && !data.frozen ? data.data : null;
  const dues = page?.data ?? [];
  const onlineAvailable = page?.online_payment.available ?? false;

  async function startPay(due: ParentFeeDue) {
    setNotice(null);
    setBusyDueId(due.id);
    const token = await getSessionToken();
    if (!token) {
      setBusyDueId(null);
      return;
    }
    const res = await startFeeCheckoutMobile(token, due.id);
    setBusyDueId(null);
    if (!res.ok) {
      const code = res.body.error?.code;
      if (code === 'PAYMENTS_UNAVAILABLE') setNotice({ tone: 'warning', message: t('parent.fees.error.unavailable') });
      else if (code === 'ALREADY_PAID') {
        setNotice({ tone: 'info', message: t('parent.fees.error.alreadyPaid') });
        await invalidateParentData(studentId);
      } else if (res.status === 403) setNotice({ tone: 'danger', message: t('parent.fees.frozen') });
      else setNotice({ tone: 'danger', message: t('parent.fees.error.start') });
      return;
    }
    setCheckout({ due, order: res.body as unknown as CheckoutOrder });
  }

  async function finish(outcome: 'success' | 'failure') {
    if (!checkout) return;
    setConfirming(true);
    const token = await getSessionToken();
    const res = token ? await confirmFeeCheckoutMobile(token, checkout.order.order_id, outcome) : null;
    setConfirming(false);
    setCheckout(null);
    await invalidateParentData(studentId);
    if (!res || !res.ok) {
      setNotice({
        tone: 'danger',
        message: res?.status === 402 ? t('parent.fees.error.failed') : t('parent.fees.error.confirm'),
      });
      return;
    }
    const result = res.body as unknown as CheckoutResult;
    if (result.status === 'refund_required') {
      setNotice({
        tone: 'warning',
        message: t('parent.fees.refundNotice', { amount: formatInr(result.refund_paise) }),
      });
      return;
    }
    void tactileSuccess();
    setToast({
      title: t('parent.fees.paidToast.title'),
      message: t('parent.fees.paidToast.message', { amount: formatInr(checkout.order.amount_paise) }),
      variant: 'success',
    });
  }

  const dateLabel = (iso: string) => formatDateLabel(iso.slice(0, 10), i18n.language);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <GlassToast toast={toast} onDismiss={dismissToast} />
      <ScreenHeader
        title={t('parent.fees.title')}
        subtitle={child.display_name}
        onBack={onBack}
        backLabel={t('parent.fees.back')}
      />
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.fees.error.load')}
        onRetry={refresh}
        frozen={frozen}
        frozenMessage={t('parent.fees.frozen')}
        empty={dues.length === 0}
        emptyTitle={t('parent.fees.empty')}
        emptyIcon={FeesTabIcon}
      >
        <View style={styles.stack}>
          {page ? (
            <GlassCard padding="lg" contentStyle={styles.summary}>
              <Text style={styles.summaryLabel}>{t('parent.fees.outstanding')}</Text>
              <Text style={styles.summaryValue}>{formatInr(page.totals.outstanding_paise)}</Text>
              {page.totals.paid_paise > 0 ? (
                <Text style={styles.meta}>{t('parent.fees.paidSoFar', { amount: formatInr(page.totals.paid_paise) })}</Text>
              ) : null}
            </GlassCard>
          ) : null}
          {page && !onlineAvailable ? <Notice tone="info" message={t('parent.fees.payAtOffice')} /> : null}

          {dues.map((due) => {
            const owes = due.remaining_paise > 0;
            return (
              <GlassCard key={due.id} padding="lg" contentStyle={styles.card}>
                <View style={styles.row}>
                  <Text style={styles.cardTitle} accessibilityRole="header">
                    {due.title}
                  </Text>
                  <StatusPill
                    // Lowered to nothing: there was no payment.
                    label={t(`parent.fees.status.${due.status === 'paid' && due.amount_paid_paise === 0 ? 'nothingDue' : due.status}`)}
                    tone={STATUS_TONE[due.status]}
                  />
                </View>
                <View style={styles.row}>
                  <Text style={styles.meta}>
                    {due.due_date ? t('parent.fees.dueOn', { date: dateLabel(due.due_date) }) : t('parent.fees.noDueDate')}
                  </Text>
                  <Text style={styles.total}>{formatInr(due.total_paise)}</Text>
                </View>
                {due.fine_paise > 0 ? (
                  <Text style={styles.meta}>
                    {t(due.late_fee_applied ? 'parent.fees.includesLateFee' : 'parent.fees.includesFine', {
                      amount: formatInr(due.fine_paise),
                    })}
                  </Text>
                ) : null}
                {due.concessions.map((c) => (
                  <Text key={c.id} style={styles.meta}>
                    {t('parent.fees.lessConcession', {
                      amount: formatInr(c.amount_paise),
                      kind: t(`parent.fees.concession.${c.kind}`),
                    })}
                  </Text>
                ))}
                {owes && due.late_fee_paise && !due.late_fee_applied && due.due_date ? (
                  <Text style={styles.lateWarn}>
                    {t('parent.fees.lateFeeWarning', {
                      date: dateLabel(due.due_date),
                      amount: formatInr(due.late_fee_paise),
                    })}
                  </Text>
                ) : null}
                {due.amount_paid_paise > 0 && owes ? (
                  <Text style={styles.meta}>
                    {t('parent.fees.partialLine', {
                      paid: formatInr(due.amount_paid_paise),
                      left: formatInr(due.remaining_paise),
                    })}
                  </Text>
                ) : null}
                {due.payments.map((p) => (
                  <FeePaymentRow
                    key={p.id}
                    payment={p}
                    childName={child.display_name}
                    onError={(message) => setNotice(message ? { tone: 'danger', message } : null)}
                  />
                ))}
                {owes && onlineAvailable ? (
                  <GlassButton
                    onPress={() => void startPay(due)}
                    loading={busyDueId === due.id}
                    disabled={busyDueId !== null}
                  >
                    {t('parent.fees.pay', { amount: formatInr(due.remaining_paise) })}
                  </GlassButton>
                ) : null}
              </GlassCard>
            );
          })}
        </View>
      </AsyncState>

      <DummyCheckoutSheet
        visible={checkout !== null}
        title={checkout?.due.title ?? ''}
        childName={child.display_name}
        amountPaise={checkout?.order.amount_paise ?? 0}
        busy={confirming}
        onPay={() => void finish('success')}
        onFail={() => void finish('failure')}
        onCancel={() => setCheckout(null)}
      />
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  stack: { gap: spacing.md },
  summary: { gap: 4 },
  summaryLabel: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  summaryValue: { fontSize: typeScale.display, fontFamily: fonts.semibold, color: colors.text },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  cardTitle: { flex: 1, fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  total: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  meta: { flexShrink: 1, fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
  lateWarn: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.warning },
}));
