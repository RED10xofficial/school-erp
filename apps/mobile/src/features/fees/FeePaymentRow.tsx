import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatInr, getFeeReceiptMobile, type ParentFeePayment } from '../../api/fees';
import { callAuthed } from '../../api/http';
import { formatDateLabel } from '../../lib/dates';
import { sharePdf } from '../../lib/share-pdf';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';

type Props = { payment: ParentFeePayment; childName: string; onError: (message: string | null) => void };

/** F56 — one payment, what happened to it later, and its receipt as a PDF. */
export function FeePaymentRow({ payment, childName, onError }: Props) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const day = (iso: string) => formatDateLabel(iso, i18n.language);
  const cancelled = payment.returns.some((r) => r.kind === 'correction');

  async function openReceipt() {
    setBusy(true);
    onError(null);
    try {
      const { html, receipt_no } = await callAuthed<{ html: string; receipt_no: string }>((token) =>
        getFeeReceiptMobile(token, payment.id, i18n.language),
      );
      await sharePdf(html, [t('parent.fees.receipt.file'), childName, receipt_no]);
    } catch {
      onError(t('parent.fees.receipt.error'));
    }
    setBusy(false);
  }

  return (
    <View style={styles.box}>
      <Text style={[styles.text, cancelled ? styles.cancelled : null]}>
        {t(payment.channel === 'cash' ? 'parent.fees.payment.cash' : 'parent.fees.payment.online', {
          amount: formatInr(payment.amount_paise),
          date: day(payment.received_on),
        })}
        {payment.paid_by_me ? ` · ${t('parent.fees.payment.byYou')}` : ''}
      </Text>
      <Text style={styles.meta}>
        {[t(`parent.fees.method.${payment.method}`), payment.receipt_no].filter(Boolean).join(' · ')}
      </Text>
      {payment.returns.map((r) => (
        <Text key={r.id} style={styles.returned}>
          {t(`parent.fees.return.${r.kind}`, { amount: formatInr(r.amount_paise), date: day(r.on), reason: r.reason })}
        </Text>
      ))}
      <GlassButton
        variant="secondary"
        size="sm"
        onPress={() => void openReceipt()}
        loading={busy}
        accessibilityLabel={t('parent.fees.receipt.openFor', {
          amount: formatInr(payment.amount_paise),
          date: day(payment.received_on),
        })}
      >
        {t('parent.fees.receipt.open')}
      </GlassButton>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  box: { gap: 4, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, alignItems: 'flex-start' },
  text: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.text },
  cancelled: { textDecorationLine: 'line-through', color: colors.textMuted },
  meta: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
  returned: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.text },
}));
