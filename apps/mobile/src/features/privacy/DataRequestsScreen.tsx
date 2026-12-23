import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { cancelDataRequestMobile, type DataRequest, type DataRequestStatus } from '../../api/data-requests';
import { callAuthed } from '../../api/http';
import { formatDateLabel, localDateToIso } from '../../lib/dates';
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
import { reloadDataRequests, useDataRequests } from './useDataRequests';

const STATUS_TONE: Record<DataRequestStatus, Tone> = {
  open: 'info',
  done: 'success',
  refused: 'warning',
  cancelled: 'neutral',
};

/** F30 — the guardian's own requests to the school and the replies. Works without a selected child. */
export function DataRequestsScreen({ onBack, onNew }: { onBack: () => void; onNew: () => void }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { data, loading, refreshing, error, refresh } = useDataRequests();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const date = (iso: string) => formatDateLabel(localDateToIso(new Date(iso)), i18n.language);

  async function cancel(row: DataRequest) {
    setBusyId(row.id);
    setFailed(false);
    try {
      await callAuthed((token) => cancelDataRequestMobile(token, row.id));
    } catch {
      setFailed(true);
    }
    // Also after a failure: the school may have answered in the meantime.
    await reloadDataRequests();
    setBusyId(null);
  }

  const confirmCancel = (row: DataRequest) =>
    Alert.alert(t('parent.dataRequests.cancel.title'), undefined, [
      { text: t('parent.dataRequests.cancel.keep'), style: 'cancel' },
      { text: t('parent.dataRequests.cancel.confirm'), style: 'destructive', onPress: () => void cancel(row) },
    ]);

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('parent.dataRequests.title')} onBack={onBack} />
      {data && data.children.length > 0 ? (
        <GlassButton onPress={onNew}>{t('parent.dataRequests.new')}</GlassButton>
      ) : null}
      {failed ? <Notice message={t('parent.dataRequests.error.cancel')} /> : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.dataRequests.error.load')}
        onRetry={refresh}
        empty={data?.data.length === 0}
        emptyTitle={t('parent.dataRequests.empty')}
        emptyMessage={t('parent.dataRequests.emptyHint')}
      >
        <View style={styles.stack}>
          {data?.data.map((row) => (
            <GlassCard key={row.id} padding="lg" contentStyle={styles.card}>
              <Text style={styles.title} accessibilityRole="header">
                {t(`parent.dataRequests.type.${row.type}`)}
              </Text>
              <StatusPill
                label={t(row.erase_on ? 'parent.dataRequests.scheduled' : `parent.dataRequests.status.${row.status}`)}
                tone={row.erase_on ? 'warning' : STATUS_TONE[row.status]}
              />
              <Text style={styles.meta}>
                {row.student_name} · {t('parent.dataRequests.sent', { date: date(row.created_at) })}
              </Text>
              {row.details ? <Text style={styles.body}>{row.details}</Text> : null}
              {row.reply ? (
                <View style={styles.reply}>
                  <Text style={styles.label}>
                    {t('parent.dataRequests.reply', { date: date(row.replied_at ?? row.created_at) })}
                  </Text>
                  <Text style={styles.body} selectable>
                    {row.reply}
                  </Text>
                </View>
              ) : null}
              {row.status === 'open' && !row.erasing ? (
                <>
                  <Text style={row.erase_on ? styles.body : styles.meta}>
                    {row.erase_on
                      ? t('parent.dataRequests.eraseOn', { date: date(row.erase_on) })
                      : t('parent.dataRequests.due', { date: date(row.due_at) })}
                  </Text>
                  <GlassButton
                    size="sm"
                    variant="secondary"
                    loading={busyId === row.id}
                    disabled={busyId != null}
                    onPress={() => confirmCancel(row)}
                  >
                    {t('parent.dataRequests.cancel.action')}
                  </GlassButton>
                </>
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
