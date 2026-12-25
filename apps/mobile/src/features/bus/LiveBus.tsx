import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from '@react-navigation/native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getLiveBusMobile, saveNearStopsMobile, type LiveBusView, type NearStops } from '../../api/bus';
import { callAuthed } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';
import { BusMap, type MapStop } from './BusMap';
import { busHeadline, isOffBus, minutesSince, rideLine } from './live-bus';

const REFRESH_MS = 15_000;

/** F44 — where the child's bus is now, renewed every 15 seconds while the page is open. */
export function useLiveBus(studentId: string, onBus: boolean) {
  const focused = useIsFocused();
  return useQuery({
    queryKey: parentKeys.busLive(studentId),
    queryFn: () => callAuthed<LiveBusView>(getLiveBusMobile),
    enabled: focused && onBus,
    staleTime: 0,
    refetchInterval: REFRESH_MS,
  });
}

type Props = { studentId: string; data: LiveBusView | undefined; isError: boolean };

export function LiveBus({ studentId, data, isError }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();

  if (!data) return isError ? <Notice tone="danger" message={t('parent.bus.live.error')} /> : null;

  const { trip } = data;
  const running = trip?.running ? trip : null;
  const seen = running?.position ? minutesSince(running.position.at) : null;
  const ride = running && data.rides[running.direction];
  const headline = running ? busHeadline(running, ride) : null;
  const stops: MapStop[] = running
    ? running.stops.flatMap((s) =>
        s.location ? [{ id: s.id, place: s.location, mine: s.id === running.child.stop_id }] : [],
      )
    : [];

  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {t('parent.bus.live.title')}
      </Text>
      {isError ? <Notice tone="danger" message={t('parent.bus.live.error')} /> : null}
      {(['morning', 'afternoon'] as const).map((direction) => {
        const ride = data.rides[direction];
        if (!ride) return null;
        const line = rideLine(direction, ride);
        const text = t(line.key, { time: line.time });
        return ride.state === 'missed' ? (
          <Notice key={direction} tone="danger" title={text} message={t('parent.bus.ride.missedHint')} />
        ) : (
          <Text key={direction} style={styles.ride} accessibilityLiveRegion="polite">
            {text}
          </Text>
        );
      })}
      {running && headline ? (
        <>
          <Text style={styles.headline} accessibilityLiveRegion="polite">
            {t(headline.key, { count: headline.count })}
          </Text>
          {running.child.expected && !isOffBus(ride) ? (
            <Text style={styles.body}>{t('parent.bus.live.expected', { time: running.child.expected })}</Text>
          ) : null}
          {running.delay_minutes > 0 ? (
            <Text style={styles.late}>{t('parent.bus.live.late', { count: running.delay_minutes })}</Text>
          ) : null}
          <BusMap
            config={data.map}
            bus={running.position}
            stops={stops}
            label={`${t('parent.bus.live.map')}. ${t(headline.key, { count: headline.count })}`}
          />
          <Text style={styles.meta}>
            {seen === null
              ? t('parent.bus.live.noPosition')
              : seen < 2
                ? t('parent.bus.live.now')
                : t('parent.bus.live.seen', { count: seen })}
          </Text>
          <View style={styles.stops}>
            <Text style={styles.meta}>{t('parent.bus.live.stops')}</Text>
            {running.stops.map((s) => (
              <View key={s.id} style={styles.stop}>
                <Text style={[styles.stopName, s.id === running.child.stop_id && styles.mine]}>
                  {[s.time, s.name].filter(Boolean).join('  ')}
                  {s.id === running.child.stop_id ? ` (${t('parent.bus.live.yourStop')})` : ''}
                </Text>
                {s.state === 'ahead' ? null : <Text style={styles.meta}>{t(`bus.stopState.${s.state}`)}</Text>}
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.body}>{t(trip ? 'parent.bus.live.ended' : 'parent.bus.live.notStarted')}</Text>
      )}
      <NearChoice studentId={studentId} value={data.near_stops} />
    </GlassCard>
  );
}

function NearChoice({ studentId, value }: { studentId: string; value: NearStops }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const client = useQueryClient();
  const [failed, setFailed] = useState(false);
  const key = parentKeys.busLive(studentId);

  async function choose(stops: NearStops) {
    const put = (near_stops: NearStops) =>
      client.setQueryData<LiveBusView>(key, (old) => (old ? { ...old, near_stops } : old));
    setFailed(false);
    await client.cancelQueries({ queryKey: key });
    put(stops);
    try {
      await callAuthed((token) => saveNearStopsMobile(token, stops));
    } catch {
      put(value);
      setFailed(true);
    }
  }

  return (
    <View style={styles.near}>
      <Text style={styles.meta}>{t('parent.bus.near.title')}</Text>
      <SegmentedControl
        value={String(value)}
        options={(['2', '3'] as const).map((n) => ({ value: n, label: t('parent.bus.near.stops', { count: Number(n) }) }))}
        onChange={(next) => void choose(next === '2' ? 2 : 3)}
      />
      {failed ? <Notice tone="danger" message={t('parent.bus.near.error')} /> : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.sm },
  title: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  headline: { fontSize: typeScale.title, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, fontFamily: fonts.regular, color: colors.text },
  ride: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.successText },
  late: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.warningText },
  meta: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
  stops: { gap: spacing.sm },
  stop: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  stopName: { flex: 1, fontSize: typeScale.body, fontFamily: fonts.regular, color: colors.text },
  mine: { fontFamily: fonts.semibold },
  near: { gap: spacing.sm, marginTop: spacing.sm },
}));
