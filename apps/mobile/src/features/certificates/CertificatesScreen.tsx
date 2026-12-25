import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  cancelCertificateMobile,
  getCertificatePageMobile,
  type Certificate,
  type CertificateStatus,
} from '../../api/certificates';
import { callAuthed } from '../../api/http';
import { formatDateLabel, localDateToIso } from '../../lib/dates';
import { sharePdf } from '../../lib/share-pdf';
import { createThemedStyles } from '../../theme/createThemedStyles';
import type { Tone } from '../../theme/tones';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';
import { reloadCertificates, useCertificates } from './useCertificates';

const STATUS_TONE: Record<CertificateStatus, Tone> = {
  open: 'info',
  issued: 'success',
  refused: 'warning',
  withdrawn: 'warning',
  cancelled: 'neutral',
};

/** F42 — certificates a parent asked for. Works without a selected child, so also after leaving. */
export function CertificatesScreen({ onBack, onNew }: { onBack: () => void; onNew: () => void }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { data, loading, refreshing, error, refresh } = useCertificates();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState<'cancel' | 'share' | null>(null);

  const date = (iso: string) => formatDateLabel(localDateToIso(new Date(iso)), i18n.language);

  async function cancel(row: Certificate) {
    setBusyId(row.id);
    setFailed(null);
    try {
      await callAuthed((token) => cancelCertificateMobile(token, row.id));
    } catch {
      setFailed('cancel');
    }
    // Also after a failure: the school may have answered in the meantime.
    await reloadCertificates();
    setBusyId(null);
  }

  async function share(row: Certificate) {
    setBusyId(row.id);
    setFailed(null);
    try {
      const { html } = await callAuthed<{ html: string }>((token) =>
        getCertificatePageMobile(token, row.id, i18n.language),
      );
      await sharePdf(html, [t(`certificates.type.${row.type}`), row.student_name]);
    } catch {
      setFailed('share');
      // It may have been withdrawn while the list was open.
      await reloadCertificates();
    }
    setBusyId(null);
  }

  const confirmCancel = (row: Certificate) =>
    Alert.alert(t('parent.certificates.cancelAsk'), undefined, [
      { text: t('parent.certificates.keep'), style: 'cancel' },
      { text: t('parent.certificates.cancel'), style: 'destructive', onPress: () => void cancel(row) },
    ]);

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader
        title={t('parent.certificates.title')}
        subtitle={t('parent.certificates.subtitle')}
        onBack={onBack}
      />
      {data && data.children.length > 0 ? (
        <GlassButton onPress={onNew}>{t('parent.certificates.new')}</GlassButton>
      ) : null}
      {failed ? <Notice message={t(`parent.certificates.error.${failed}`)} /> : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.certificates.error.load')}
        onRetry={refresh}
        empty={data?.data.length === 0}
        emptyTitle={t('parent.certificates.empty')}
      >
        <View style={styles.stack}>
          {data?.data.map((row) => (
            <GlassCard key={row.id} padding="lg" contentStyle={styles.card}>
              <Text style={styles.title} accessibilityRole="header">
                {t(`certificates.type.${row.type}`)}
              </Text>
              <StatusPill label={t(`certificates.status.${row.status}`)} tone={STATUS_TONE[row.status]} />
              <Text style={styles.meta}>
                {row.student_name} · {t('parent.certificates.asked', { date: date(row.created_at) })}
              </Text>
              {row.number ? (
                <Text style={styles.meta}>{t('parent.certificates.number', { number: row.number })}</Text>
              ) : null}
              {row.fee_year ? (
                <Text style={styles.meta}>
                  {t('certificates.feeYear')}: {row.fee_year}
                </Text>
              ) : null}
              {row.purpose ? <Text style={styles.body}>{row.purpose}</Text> : null}
              {row.reply ? (
                <View style={styles.reply}>
                  <Text style={styles.label}>{t('parent.certificates.reply')}</Text>
                  <Text style={styles.body} selectable>
                    {row.reply}
                  </Text>
                </View>
              ) : null}
              {row.status === 'issued' ? (
                <>
                  <Text style={styles.meta}>{t('parent.certificates.unsigned')}</Text>
                  <GlassButton
                    size="sm"
                    loading={busyId === row.id}
                    disabled={busyId != null}
                    onPress={() => void share(row)}
                  >
                    {t('parent.certificates.share')}
                  </GlassButton>
                </>
              ) : null}
              {row.status === 'open' ? (
                <GlassButton
                  size="sm"
                  variant="secondary"
                  loading={busyId === row.id}
                  disabled={busyId != null}
                  onPress={() => confirmCancel(row)}
                >
                  {t('parent.certificates.cancel')}
                </GlassButton>
              ) : null}
            </GlassCard>
          ))}
        </View>
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  stack: { gap: spacing.md },
  card: { gap: spacing.sm },
  reply: { gap: 4, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  title: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  meta: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
