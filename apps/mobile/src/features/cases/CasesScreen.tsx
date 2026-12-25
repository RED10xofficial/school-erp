import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { askPrincipalMobile, cancelCaseMobile, type CaseStatus, type OwnCase } from '../../api/cases';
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
import { reloadCases, useCases, type CasesRole } from './useCases';

const STATUS_TONE: Record<CaseStatus, Tone> = {
  new: 'info',
  handling: 'warning',
  closed: 'success',
  cancelled: 'neutral',
};

type Props = { role: CasesRole; onBack: () => void; /** Only parents send concerns. */ onNew?: () => void };

/** F46 — what this person sent to the school, and the answers. Works without a selected child. */
export function CasesScreen({ role, onBack, onNew }: Props) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { data, loading, refreshing, error, refresh } = useCases(role);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const date = (iso: string) => formatDateLabel(localDateToIso(new Date(iso)), i18n.language);

  async function change(row: OwnCase, call: typeof cancelCaseMobile) {
    setBusyId(row.id);
    setFailed(false);
    try {
      await callAuthed((token) => call(token, row.id));
    } catch {
      setFailed(true);
    }
    // Also after a failure: the school may have answered in the meantime.
    await reloadCases(role);
    setBusyId(null);
  }

  const ask = (row: OwnCase, what: 'cancel' | 'principal') =>
    Alert.alert(t(`cases.${what}.title`), t(`cases.${what}.body`), [
      { text: t('cases.goBack'), style: 'cancel' },
      {
        text: t(`cases.${what}.action`),
        style: what === 'cancel' ? 'destructive' : 'default',
        onPress: () => void change(row, what === 'cancel' ? cancelCaseMobile : askPrincipalMobile),
      },
    ]);

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('cases.title')} onBack={onBack} />
      {onNew && data && data.children.length > 0 ? (
        <GlassButton onPress={onNew}>{t('cases.new.title')}</GlassButton>
      ) : null}
      <Text style={styles.meta}>{t('cases.reportHint')}</Text>
      {failed ? <Notice message={t('cases.error.change')} /> : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('cases.error.load')}
        onRetry={refresh}
        empty={data?.data.length === 0}
        emptyTitle={t('cases.empty')}
        emptyMessage={t('cases.emptyHint')}
      >
        <View style={styles.stack}>
          {data?.data.map((row) => (
            <GlassCard key={row.id} padding="lg" contentStyle={styles.card}>
              <Text style={styles.title} accessibilityRole="header">
                {t(`cases.topic.${row.kind}.${row.topic}`)}
              </Text>
              <StatusPill label={t(`cases.status.${row.status}`)} tone={STATUS_TONE[row.status]} />
              <Text style={styles.meta}>
                {[t(`cases.kind.${row.kind}`), row.student_name, t('cases.sent', { date: date(row.created_at) })].join(' · ')}
              </Text>
              {row.message ? <Text style={styles.quote}>“{row.message}”</Text> : null}
              {row.details ? <Text style={styles.body}>{row.details}</Text> : null}
              {row.replies.map((reply) => (
                <View key={reply.at} style={styles.reply}>
                  <Text style={styles.label}>{t('cases.reply', { date: date(reply.at) })}</Text>
                  <Text style={styles.body} selectable>
                    {reply.text}
                  </Text>
                </View>
              ))}
              {row.status === 'new' || row.status === 'handling' ? (
                <Text style={styles.meta}>
                  {t(row.principal_only && data.has_principal ? 'cases.duePrincipal' : 'cases.due', { date: date(row.due_at) })}
                </Text>
              ) : null}
              {row.can_cancel || row.can_escalate ? (
                <GlassButton
                  size="sm"
                  variant="secondary"
                  loading={busyId === row.id}
                  disabled={busyId != null}
                  onPress={() => ask(row, row.can_cancel ? 'cancel' : 'principal')}
                >
                  {t(row.can_cancel ? 'cases.cancel.action' : 'cases.principal.action')}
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
  quote: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.textMuted },
  meta: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
