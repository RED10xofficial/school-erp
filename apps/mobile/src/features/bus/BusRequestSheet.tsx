import { useEffect, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  createBusRequestMobile,
  listBusRouteOptionsMobile,
  type BusRequestType,
  type BusRouteOption,
  type BusStop,
  type MapConfig,
  type Place,
} from '../../api/bus';
import { getSessionToken } from '../../lib/session';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { GlassSurface } from '../../ui/glass/GlassSurface';
import { Notice } from '../../ui/layout/Notice';
import { BusMap } from './BusMap';

type BusRequestSheetProps = {
  /** null = closed. */
  type: BusRequestType | null;
  map: MapConfig | null;
  mapStart: Place | null;
  onClose: () => void;
  onSent: (result: { deduplicated: boolean }) => void;
};

/**
 * F15 — one sheet for every bus request. Stop and route pickers only load for a child already
 * on the bus; join and new-stop requests take a place in words, and a rough one on a map only if the
 * parent wants to (F60). The phone's own location is never asked for.
 */
/** Kerala, when the school has no stop on the map yet. */
const KERALA: Place = { lat: 10.3, lng: 76.4 };

export function BusRequestSheet({ type, map, mapStart, onClose, onSent }: BusRequestSheetProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [routes, setRoutes] = useState<BusRouteOption[] | null>(null);
  const [routeId, setRouteId] = useState<string | null>(null);
  const [stopId, setStopId] = useState<string | null>(null);
  const [place, setPlace] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  /** Set once the parent has moved the map. */
  const [spot, setSpot] = useState<Place | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const picksStop = type === 'change_stop' || type === 'change_route';
  const needsPlace = type === 'join' || type === 'new_stop';

  useEffect(() => {
    setRouteId(null);
    setStopId(null);
    setPlace('');
    setMapOpen(false);
    setSpot(null);
    setNote('');
    setError(null);
    setRoutes(null);
    if (type !== 'change_stop' && type !== 'change_route') return;
    let live = true;
    void (async () => {
      const token = await getSessionToken();
      const res = token ? await listBusRouteOptionsMobile(token) : null;
      if (!live) return;
      if (!res?.ok) {
        setError(t('parent.bus.error.load'));
        return;
      }
      const options = (res.body as unknown as { data: BusRouteOption[] }).data;
      setRoutes(options);
      if (type === 'change_stop') setRouteId(options.find((r) => r.is_current)?.id ?? null);
    })();
    return () => {
      live = false;
    };
  }, [type, t]);

  const routeChoices = (routes ?? []).filter((r) => !r.is_current && r.stops.length > 0);
  const selectedRoute = (routes ?? []).find((r) => r.id === routeId);
  const stopChoices = (selectedRoute?.stops ?? []).filter((s) => !s.is_current);
  const ready =
    type === 'leave' ||
    (needsPlace && place.trim().length > 0) ||
    (picksStop && Boolean(routeId) && Boolean(stopId));

  async function send() {
    if (!type || !ready) return;
    setSending(true);
    setError(null);
    const token = await getSessionToken();
    const res = token
      ? await createBusRequestMobile(token, {
          type,
          ...(picksStop ? { route_id: routeId!, stop_id: stopId! } : {}),
          ...(needsPlace ? { place_text: place.trim() } : {}),
          ...(needsPlace && mapOpen && spot ? { place: spot } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        })
      : null;
    setSending(false);
    if (!res?.ok) {
      setError(
        res?.status === 403
          ? t('parent.bus.frozen')
          : (res?.body.error?.message ?? t('parent.bus.error.send')),
      );
      return;
    }
    onSent({ deduplicated: Boolean((res.body as unknown as { deduplicated?: boolean }).deduplicated) });
  }

  return (
    <Modal visible={type !== null} animationType="slide" transparent onRequestClose={sending ? undefined : onClose}>
      <View style={styles.backdrop}>
        <GlassSurface material="chrome" borderRadius={radius.xl} style={styles.panel}>
          <ScrollView
            contentContainerStyle={[styles.inner, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
            keyboardShouldPersistTaps="handled"
            accessibilityViewIsModal
          >
            <Text style={styles.title} accessibilityRole="header">
              {type ? t(`parent.bus.request.title.${type}`) : ''}
            </Text>
            {type ? <Text style={styles.body}>{t(`parent.bus.request.intro.${type}`)}</Text> : null}
            {error ? <Notice tone="danger" message={error} /> : null}

            {type === 'change_route' && routes ? (
              routeChoices.length === 0 ? (
                <Notice tone="info" message={t('parent.bus.request.noOtherRoutes')} />
              ) : (
                <View style={styles.group}>
                  <Text style={styles.label}>{t('parent.bus.request.pickRoute')}</Text>
                  {routeChoices.map((r) => (
                    <Choice
                      key={r.id}
                      label={r.name}
                      selected={r.id === routeId}
                      onPress={() => {
                        setRouteId(r.id);
                        setStopId(null);
                      }}
                    />
                  ))}
                </View>
              )
            ) : null}

            {picksStop && selectedRoute ? (
              stopChoices.length === 0 ? (
                <Notice tone="info" message={t('parent.bus.request.noOtherStops')} />
              ) : (
                <View style={styles.group}>
                  <Text style={styles.label}>{t('parent.bus.request.pickStop')}</Text>
                  {stopChoices.map((s) => (
                    <Choice
                      key={s.id}
                      label={s.name}
                      detail={stopTimeLine(s, t)}
                      selected={s.id === stopId}
                      onPress={() => setStopId(s.id)}
                    />
                  ))}
                </View>
              )
            ) : null}

            {needsPlace ? (
              <TextField
                label={t(type === 'join' ? 'parent.bus.request.areaLabel' : 'parent.bus.request.stopLabel')}
                placeholder={t(type === 'join' ? 'parent.bus.request.areaHint' : 'parent.bus.request.stopHint')}
                value={place}
                onChangeText={setPlace}
                maxLength={300}
              />
            ) : null}
            {needsPlace && map ? (
              <View style={styles.group}>
                <Text style={styles.body}>{t('parent.bus.request.map.why')}</Text>
                {mapOpen ? (
                  <>
                    <Text style={styles.label}>{t('parent.bus.request.map.move')}</Text>
                    <BusMap
                      config={map}
                      bus={null}
                      stops={[]}
                      label={t('parent.bus.request.map.label')}
                      pick={{ start: mapStart ?? KERALA, zoom: mapStart ? 13 : 8, onMove: setSpot }}
                    />
                    <Text style={styles.body}>{t(spot ? 'parent.bus.request.map.set' : 'parent.bus.request.map.notSet')}</Text>
                  </>
                ) : null}
                <GlassButton
                  variant="secondary"
                  onPress={() => {
                    setMapOpen(!mapOpen);
                    setSpot(null);
                  }}
                >
                  {t(mapOpen ? 'parent.bus.request.map.without' : 'parent.bus.request.map.open')}
                </GlassButton>
              </View>
            ) : null}
            {type ? (
              <TextField
                label={t('parent.bus.request.noteLabel')}
                placeholder={t('parent.bus.request.noteHint')}
                value={note}
                onChangeText={setNote}
                maxLength={300}
                multiline
                minHeight={72}
              />
            ) : null}

            <GlassButton
              variant={type === 'leave' ? 'danger' : 'primary'}
              onPress={() => void send()}
              loading={sending}
              disabled={sending || !ready}
            >
              {t('parent.bus.request.send')}
            </GlassButton>
            <GlassButton variant="ghost" onPress={onClose} disabled={sending}>
              {t('parent.bus.request.cancel')}
            </GlassButton>
          </ScrollView>
        </GlassSurface>
      </View>
    </Modal>
  );
}

export function stopTimeLine(stop: BusStop, t: (key: string, opts?: Record<string, string>) => string): string {
  return [
    stop.pickup_time ? t('parent.bus.pickupAt', { time: stop.pickup_time }) : null,
    stop.drop_time ? t('parent.bus.dropAt', { time: stop.drop_time }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function Choice({
  label,
  detail,
  selected,
  onPress,
}: {
  label: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <GlassPressable
      haptic="selection"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      style={[styles.choice, selected && styles.choiceSelected]}
    >
      <Text style={[styles.choiceLabel, selected && styles.choiceLabelSelected]}>{label}</Text>
      {detail ? <Text style={styles.choiceDetail}>{detail}</Text> : null}
    </GlassPressable>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlayScrim },
  panel: { maxHeight: '90%' },
  inner: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
  group: { gap: spacing.sm },
  label: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  choice: {
    minHeight: touch.comfort,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
  },
  choiceSelected: { borderColor: colors.primaryAccent, backgroundColor: colors.primaryMuted },
  choiceLabel: { fontSize: typeScale.body, fontFamily: fonts.regular, color: colors.text },
  choiceLabelSelected: { fontFamily: fonts.semibold, color: colors.primaryAccent },
  choiceDetail: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
}));
