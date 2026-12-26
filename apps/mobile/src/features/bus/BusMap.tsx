import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { MapConfig } from '../../api/bus';
import {
  fit,
  MAX_ZOOM,
  MIN_ZOOM,
  moveCenter,
  TILE,
  tilesFor,
  toPlace,
  toScreen,
  toWorld,
  type LatLng,
  type Size,
  type WorldPoint,
} from '../../lib/map-tiles';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

export type MapStop = { id: string; place: LatLng; mine: boolean };

type Props = {
  config: MapConfig;
  bus: LatLng | null;
  stops: MapStop[];
  label: string;
  /** F60 — choose a place: the map moves under a pin that stays in the middle. */
  pick?: { start: LatLng; zoom: number; onMove: (place: LatLng) => void };
};

const HEIGHT = 300;

/**
 * F44 — the bus and its stops on OpenStreetMap. Plain pictures, so it needs no map service, key or
 * extra native part. It follows the bus until the parent moves the map.
 */
export function BusMap({ config, bus, stops, label, pick }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [size, setSize] = useState<Size | null>(null);
  const [chosen, setChosen] = useState<{ center: WorldPoint; zoom: number } | null>(null);

  const mine = stops.find((s) => s.mine);
  const focus = [bus, mine?.place].flatMap((p) => (p ? [toWorld(p)] : []));
  const points = focus.length > 0 ? focus : stops.map((s) => toWorld(s.place));
  const begin = pick ? { center: toWorld(pick.start), zoom: pick.zoom } : null;
  const view = !size ? null : (chosen ?? begin ?? (points.length > 0 ? fit(points, size) : null));

  const onMove = pick?.onMove;
  useEffect(() => {
    if (chosen) onMove?.(toPlace(chosen.center));
  }, [chosen, onMove]);

  // The gesture handlers are made once and read the view of the moment.
  const viewRef = useRef(view);
  viewRef.current = view;
  const start = useRef(view);
  const picking = Boolean(pick);
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Choosing a place: at the first touch, or the page around the map would scroll instead.
        onStartShouldSetPanResponder: () => picking,
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
        onPanResponderGrant: () => {
          start.current = viewRef.current;
        },
        onPanResponderMove: (_, g) => {
          const from = start.current;
          if (from && (g.dx || g.dy)) setChosen({ zoom: from.zoom, center: moveCenter(from.center, g.dx, g.dy, from.zoom) });
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [picking],
  );

  if (points.length === 0 && !pick) return null;

  const zoomBy = (step: number) => {
    if (view) setChosen({ center: view.center, zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom + step)) });
  };
  const spot = (place: LatLng) => (view && size ? toScreen(toWorld(place), view.center, view.zoom, size) : null);

  return (
    <View>
      <View
        style={styles.box}
        onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      >
        <View style={styles.fill} accessible accessibilityRole="image" accessibilityLabel={label} {...pan.panHandlers}>
          {view && size
            ? tilesFor(config.tiles, view.center, view.zoom, size).map((tile) => (
                <Image key={tile.key} source={{ uri: tile.url }} style={[styles.tile, { left: tile.left, top: tile.top }]} />
              ))
            : null}
          {stops.map((stop) => {
            const at = spot(stop.place);
            return at ? <View key={stop.id} style={[styles.stop, stop.mine && styles.mine, at]} /> : null;
          })}
          {bus && spot(bus) ? <View style={[styles.bus, spot(bus)]} /> : null}
        </View>
        {pick ? <View pointerEvents="none" style={styles.pin} /> : null}
        <View style={styles.controls}>
          <MapButton text="+" label={t('parent.bus.live.zoomIn')} onPress={() => zoomBy(1)} />
          <MapButton text="−" label={t('parent.bus.live.zoomOut')} onPress={() => zoomBy(-1)} />
          {chosen && !pick ? <MapButton text="◎" label={t('parent.bus.live.center')} onPress={() => setChosen(null)} /> : null}
        </View>
      </View>
      <Text style={styles.credit}>{config.credit}</Text>
    </View>
  );
}

function MapButton({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable style={styles.button} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <Text style={styles.buttonText}>{text}</Text>
    </Pressable>
  );
}

// The map itself is light in both appearances, so what lies on it keeps fixed colors.
const useStyles = createThemedStyles(({ colors }) => ({
  box: { height: HEIGHT, borderRadius: 16, overflow: 'hidden', backgroundColor: '#E8E6E1' },
  fill: { flex: 1 },
  tile: { position: 'absolute', width: TILE, height: TILE },
  stop: {
    position: 'absolute',
    width: 14,
    height: 14,
    marginLeft: -7,
    marginTop: -7,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: '#2F4A6B',
  },
  mine: { width: 22, height: 22, marginLeft: -11, marginTop: -11, borderRadius: 11, borderWidth: 3, backgroundColor: '#B54708' },
  bus: {
    position: 'absolute',
    width: 30,
    height: 30,
    marginLeft: -15,
    marginTop: -15,
    borderRadius: 15,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    backgroundColor: '#006D6D',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  // As wide as the place is rough at the usual zoom: not a point on one house.
  pin: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 44,
    height: 44,
    marginLeft: -22,
    marginTop: -22,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: '#B54708',
    backgroundColor: 'rgba(181, 71, 8, 0.25)',
  },
  controls: { position: 'absolute', right: spacing.sm, top: spacing.sm, gap: spacing.sm },
  button: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8DAD6',
  },
  buttonText: { fontSize: 22, lineHeight: 26, fontFamily: fonts.semibold, color: '#1F4C47' },
  credit: { marginTop: 4, fontSize: 11, fontFamily: fonts.regular, color: colors.textMuted, textAlign: 'right' },
}));
