import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  getParentBusMobile,
  type BusRequestStatus,
  type BusRequestType,
  type BusServiceStatus,
  type ParentBusRequest,
  type ParentBusView,
} from '../../api/bus';
import { callConsented } from '../../api/http';
import { invalidateParentData } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import type { Tone } from '../../theme/tones';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassToast, type GlassToastPayload } from '../../ui/GlassToast';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';
import { BusRequestSheet, stopTimeLine } from './BusRequestSheet';
import { LiveBus, useLiveBus } from './LiveBus';

type ParentBusScreenProps = { studentId: string; onBack?: () => void };

const SERVICE_TONE: Record<BusServiceStatus, Tone> = {
  normal: 'success',
  delayed: 'warning',
  route_changed: 'warning',
  breakdown: 'danger',
  not_running: 'danger',
};
const REQUEST_TONE: Record<BusRequestStatus, Tone> = {
  open: 'info',
  approved: 'success',
  rejected: 'danger',
  superseded: 'neutral',
};

/**
 * F15 — the child's school bus: route, stop, times and today's status, plus requests to the
 * office. A child not on the bus sees only "request a bus" and their own past requests (AC 1, 5).
 * F44 adds where the bus is now. Requests still name places in words, never on a map (AC 4).
 */
export function ParentBusScreen({ studentId, onBack }: ParentBusScreenProps) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [sheet, setSheet] = useState<BusRequestType | null>(null);
  const [toast, setToast] = useState<GlassToastPayload | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.bus(studentId),
    queryFn: () => callConsented<ParentBusView>(getParentBusMobile),
  });

  const frozen = data?.frozen ?? false;
  const view = data && !data.frozen ? data.data : null;
  const enrolment = view?.enrolment ?? null;
  const live = useLiveBus(studentId, enrolment !== null);
  // The live answer is newer: the driver may have reported something since the page opened.
  const route = live.data?.route ?? enrolment?.route ?? null;
  const requests = view?.requests ?? [];
  const openTypes = new Set(requests.filter((r) => r.status === 'open').map((r) => r.type));
  const dateLabel = (iso: string) => formatDateLabel(iso.slice(0, 10), i18n.language);

  async function handleSent({ deduplicated }: { deduplicated: boolean }) {
    setSheet(null);
    await invalidateParentData(studentId);
    setToast({
      title: t('parent.bus.sentToast.title'),
      message: t(deduplicated ? 'parent.bus.sentToast.joined' : 'parent.bus.sentToast.message'),
      variant: 'success',
    });
  }

  function requestLine(r: ParentBusRequest): string {
    const target = r.stop && r.route ? `${r.stop.name} (${r.route.name})` : (r.place_text ?? '');
    const label = t(`parent.bus.request.type.${r.type}`);
    return target ? `${label}: ${target}` : label;
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <GlassToast toast={toast} onDismiss={dismissToast} />
      <ScreenHeader title={t('parent.bus.title')} subtitle={child.display_name} onBack={onBack} backLabel={t('parent.bus.back')} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.bus.error.load')}
        onRetry={refresh}
        frozen={frozen}
        frozenMessage={t('parent.bus.frozen')}
      >
        <View style={styles.stack}>
          {enrolment ? (
            <GlassCard padding="lg" contentStyle={styles.card}>
              <View style={styles.row}>
                <Text style={styles.cardTitle} accessibilityRole="header">
                  {route?.name ?? ''}
                </Text>
                {route ? (
                  <StatusPill
                    label={t(`parent.bus.service.${route.service_status}`)}
                    tone={SERVICE_TONE[route.service_status]}
                  />
                ) : null}
              </View>
              {route?.status_note ? <Text style={styles.statusNote}>{route.status_note}</Text> : null}
              {enrolment.stop ? (
                <View style={styles.stopBlock}>
                  <Text style={styles.label}>{t('parent.bus.stop')}</Text>
                  <Text style={styles.stopName}>{enrolment.stop.name}</Text>
                  {stopTimeLine(enrolment.stop, t) ? (
                    <Text style={styles.meta}>{stopTimeLine(enrolment.stop, t)}</Text>
                  ) : null}
                </View>
              ) : null}
              <Text style={styles.meta}>{t('parent.bus.since', { date: dateLabel(enrolment.started_on) })}</Text>
            </GlassCard>
          ) : view ? (
            <GlassCard padding="lg" contentStyle={styles.card}>
              <Text style={styles.cardTitle} accessibilityRole="header">
                {t('parent.bus.notEnrolled.title')}
              </Text>
              <Text style={styles.body}>{t('parent.bus.notEnrolled.body')}</Text>
              <GlassButton onPress={() => setSheet('join')} disabled={openTypes.has('join')}>
                {t(openTypes.has('join') ? 'parent.bus.notEnrolled.pending' : 'parent.bus.action.join')}
              </GlassButton>
            </GlassCard>
          ) : null}

          {enrolment ? <LiveBus studentId={studentId} data={live.data} isError={live.isError} /> : null}

          {enrolment ? (
            <View style={styles.actions}>
              <GlassButton variant="secondary" onPress={() => setSheet('change_stop')}>
                {t('parent.bus.action.change_stop')}
              </GlassButton>
              <GlassButton variant="secondary" onPress={() => setSheet('change_route')}>
                {t('parent.bus.action.change_route')}
              </GlassButton>
              <GlassButton variant="secondary" onPress={() => setSheet('new_stop')}>
                {t('parent.bus.action.new_stop')}
              </GlassButton>
              <GlassButton variant="ghost" onPress={() => setSheet('leave')} disabled={openTypes.has('leave')}>
                {t('parent.bus.action.leave')}
              </GlassButton>
            </View>
          ) : null}

          {requests.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                {t('parent.bus.requests')}
              </Text>
              <ListGroup>
                {requests.map((r) => (
                  <ListRow
                    key={r.id}
                    title={requestLine(r)}
                    subtitle={r.decision_note ?? r.note ?? undefined}
                    meta={t('parent.bus.requestedOn', { date: dateLabel(r.created_at) })}
                    trailing={<StatusPill label={t(`parent.bus.request.status.${r.status}`)} tone={REQUEST_TONE[r.status]} />}
                  />
                ))}
              </ListGroup>
            </View>
          ) : null}
        </View>
      </AsyncState>

      <BusRequestSheet type={sheet} onClose={() => setSheet(null)} onSent={(result) => void handleSent(result)} />
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  stack: { gap: spacing.md },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  cardTitle: { flex: 1, fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  statusNote: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.warning },
  stopBlock: { gap: 2, paddingVertical: 4 },
  label: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  stopName: { fontSize: typeScale.headline, fontFamily: fonts.regular, color: colors.text },
  body: { fontSize: typeScale.body, fontFamily: fonts.regular, color: colors.text },
  meta: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
  actions: { gap: spacing.sm },
  section: { gap: spacing.sm },
  sectionTitle: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
}));
