import { Modal, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatInr } from '../../api/fees';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassSurface } from '../../ui/glass/GlassSurface';
import { Notice } from '../../ui/layout/Notice';

type DummyCheckoutSheetProps = {
  visible: boolean;
  title: string;
  childName: string;
  amountPaise: number;
  busy: boolean;
  onPay: () => void;
  onFail: () => void;
  onCancel: () => void;
};

/**
 * F14 — stand-in for the Razorpay checkout popup while Razorpay is not connected.
 * It is clearly labelled as a test: no card, UPI or bank details are asked for and no money
 * moves. "Pay" and "Simulate failure" tell the server which outcome to record.
 */
export function DummyCheckoutSheet({
  visible,
  title,
  childName,
  amountPaise,
  busy,
  onPay,
  onFail,
  onCancel,
}: DummyCheckoutSheetProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={busy ? undefined : onCancel}>
      <View style={styles.backdrop}>
        <GlassSurface material="chrome" borderRadius={radius.xl} style={styles.panel}>
          <View
            style={[styles.inner, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
            accessibilityViewIsModal
          >
            <Text style={styles.brand} accessibilityRole="header">
              {t('parent.fees.checkout.brand')}
            </Text>
            <Notice tone="warning" title={t('parent.fees.checkout.testTitle')} message={t('parent.fees.checkout.testBody')} />
            <View style={styles.summary}>
              <Text style={styles.label}>{t('parent.fees.checkout.payingFor', { name: childName })}</Text>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.amount} accessibilityLabel={t('parent.fees.checkout.amountA11y', { amount: formatInr(amountPaise) })}>
                {formatInr(amountPaise)}
              </Text>
            </View>
            <GlassButton onPress={onPay} loading={busy} disabled={busy}>
              {t('parent.fees.checkout.pay', { amount: formatInr(amountPaise) })}
            </GlassButton>
            <GlassButton variant="danger" onPress={onFail} disabled={busy}>
              {t('parent.fees.checkout.simulateFailure')}
            </GlassButton>
            <GlassButton variant="ghost" onPress={onCancel} disabled={busy}>
              {t('parent.fees.checkout.cancel')}
            </GlassButton>
          </View>
        </GlassSurface>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlayScrim },
  panel: { maxHeight: '90%' },
  inner: { padding: spacing.lg, gap: spacing.md },
  brand: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  summary: { gap: 4, paddingVertical: spacing.sm },
  label: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  title: { fontSize: typeScale.body, fontFamily: fonts.regular, color: colors.text },
  amount: { fontSize: typeScale.display, fontFamily: fonts.semibold, color: colors.text },
}));
