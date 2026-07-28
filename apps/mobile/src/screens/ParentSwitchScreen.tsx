import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { classSyncHeroSource } from '../assets/images';
import { ChildAvatarTile, SearchChildTile } from '../components/ChildAvatarTile';
import { HillCap } from '../components/HillCap';
import { HillHeroTitles } from '../components/HillHeroTitles';
import type { LinkedChildSummary, LinkedChildrenPage } from '../lib/api';
import { listChildrenMobile, setActiveChildMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { formStyles } from '../theme/formStyles';
import { colors, glass, hill, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

const GATE_COLUMNS = 2;
const GRID_GAP = spacing.md;
const BASE_HERO_RATIO = 0.56;
const PROFILE_TILE_MAX = 96;
const HERO_IMAGE_BLEED = 0.18;

type ParentSwitchScreenProps = {
  searchEnabled: boolean;
  onSelected: (child: LinkedChildSummary) => void;
  embedded?: boolean;
};

type SwitchMode = 'gate' | 'browse';

/** Curved cap + solid fill pinned with parent — same opacity as auth sheets. */
function ProfileSheetGlass({ width, children }: { width: number; children: ReactNode }) {
  return (
    <View style={styles.sheetGlassPanel}>
      <View style={styles.sheetFill} />
      <HillCap width={width} />
      <View style={styles.sheetGlassContent}>{children}</View>
    </View>
  );
}

type SwitchHeroProps = {
  width: number;
  height: number;
};

function SwitchHero({ width, height }: SwitchHeroProps) {
  const imageHeight = height * (1 + HERO_IMAGE_BLEED);
  const imageTop = -height * (HERO_IMAGE_BLEED * 0.55);
  const imageWidth = width * 1.35;
  const imageLeft = -width * 0.22;

  return (
    <View style={[styles.heroBackdrop, { width, height }]}>
      <Image
        source={classSyncHeroSource}
        style={{
          position: 'absolute',
          left: imageLeft,
          width: imageWidth,
          height: imageHeight,
          top: imageTop,
        }}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="switchHeroScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity={0.15} />
            <Stop offset="0.5" stopColor="#000000" stopOpacity={0.28} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.45} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill="url(#switchHeroScrim)" />
      </Svg>
    </View>
  );
}

export function ParentSwitchScreen({
  searchEnabled,
  onSelected,
  embedded = false,
}: ParentSwitchScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [items, setItems] = useState<LinkedChildSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selecting, setSelecting] = useState<string | null>(null);
  const [mode, setMode] = useState<SwitchMode>('gate');

  const heroHeight = useMemo(
    () => Math.max(240, windowHeight * BASE_HERO_RATIO),
    [windowHeight],
  );

  const gateTileSize = useMemo(() => {
    const horizontalPad = spacing.lg * 2;
    const gapTotal = GRID_GAP * (GATE_COLUMNS - 1);
    const available = windowWidth - horizontalPad - gapTotal;
    return Math.min(PROFILE_TILE_MAX, Math.floor(available / GATE_COLUMNS));
  }, [windowWidth]);

  const embeddedTileSize = useMemo(() => {
    const horizontalPad = spacing.md * 2;
    const gapTotal = GRID_GAP * (GATE_COLUMNS - 1);
    const available = windowWidth - horizontalPad - gapTotal;
    return Math.min(112, Math.floor(available / GATE_COLUMNS));
  }, [windowWidth]);

  const hasMoreAccounts = items.length > 3 || nextCursor != null;

  /** Gate slots: ≤2 → one row; 3 → 2+1; >3 → 2+2 with search as 4th. */
  const gateRows = useMemo((): (LinkedChildSummary | 'search')[][] => {
    if (hasMoreAccounts) {
      const top = items.slice(0, 2);
      const bottom: (LinkedChildSummary | 'search')[] = [];
      if (items[2]) bottom.push(items[2]);
      bottom.push('search');
      return [top, bottom].filter((row) => row.length > 0);
    }
    if (items.length <= 2) {
      return items.length > 0 ? [items.slice(0, 2)] : [];
    }
    return [items.slice(0, 2), items.slice(2, 4)];
  }, [hasMoreAccounts, items]);

  const titleTop = useMemo(() => {
    const block = spacing.xl + typeScale.display + typeScale.link + spacing.sm;
    return Math.max(insets.top + spacing.md, heroHeight - hill.overlap - block);
  }, [heroHeight, insets.top]);

  const load = useCallback(
    async (opts?: { q?: string; cursor?: string; append?: boolean }) => {
      const append = opts?.append ?? false;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      const token = await getSessionToken();
      if (!token) {
        setError(t('parent.error.load'));
        setLoading(false);
        setLoadingMore(false);
        return;
      }
      const result = await listChildrenMobile(token, opts?.q, opts?.cursor);
      if (!result.ok) {
        setError(t('parent.error.load'));
        setLoading(false);
        setLoadingMore(false);
        return;
      }
      const page = result.body as LinkedChildrenPage;
      setItems((prev) => (append ? [...prev, ...(page.items ?? [])] : page.items ?? []));
      setNextCursor(page.next_cursor ?? null);
      setLoading(false);
      setLoadingMore(false);
    },
    [t],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSelect(child: LinkedChildSummary) {
    setSelecting(child.student_id);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.error.load'));
      setSelecting(null);
      return;
    }
    const result = await setActiveChildMobile(token, child.student_id);
    if (!result.ok) {
      setError(t('parent.error.load'));
      setSelecting(null);
      return;
    }
    onSelected(child);
    setSelecting(null);
  }

  const listHeader = (
    <View style={embedded ? styles.sheetHeaderEmbedded : styles.sheetHeaderInner}>
      {embedded ? <Text style={styles.sheetPrompt}>{t('parent.switch.title')}</Text> : null}
      {searchEnabled ? (
        <TextInput
          style={[styles.search, embedded && styles.searchEmbedded]}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => void load({ q: query.trim() || undefined })}
          placeholder={t('parent.switch.search')}
          placeholderTextColor={embedded ? colors.textMuted : colors.profileSheetMuted}
          accessibilityLabel={t('parent.switch.search')}
        />
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );

  function renderGateSlot(cell: LinkedChildSummary | 'search', key: string) {
    if (cell === 'search') {
      return (
        <SearchChildTile
          key={key}
          size={gateTileSize}
          label={t('parent.switch.searchAccount')}
          disabled={selecting != null}
          onPress={() => setMode('browse')}
        />
      );
    }
    return (
      <ChildAvatarTile
        key={key}
        child={cell}
        size={gateTileSize}
        theme="dark"
        variant="netflix"
        selecting={selecting === cell.student_id}
        disabled={selecting != null}
        onPress={() => void handleSelect(cell)}
      />
    );
  }

  const gateGrid = (
    <View style={styles.gateGrid}>
      {gateRows.map((row, rowIndex) => (
        <View key={`row-${rowIndex}`} style={styles.gridRow}>
          {row.map((cell, colIndex) =>
            renderGateSlot(
              cell,
              cell === 'search' ? 'search' : `${cell.student_id}-${rowIndex}-${colIndex}`,
            ),
          )}
        </View>
      ))}
    </View>
  );

  if (!embedded && mode === 'browse') {
    return (
      <View style={[styles.rootFull, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.browseHeader}>
          <Pressable
            onPress={() => setMode('gate')}
            style={styles.browseBack}
            accessibilityRole="button"
            accessibilityLabel={t('parent.switch.back')}
          >
            <Text style={styles.browseBackLabel}>{t('parent.switch.back')}</Text>
          </Pressable>
          <Text style={styles.browseTitle}>{t('parent.switch.allAccounts')}</Text>
          <View style={styles.browseBack} />
        </View>
        {listHeader}
        <FlatList
          style={styles.browseList}
          data={items}
          keyExtractor={(item) => item.student_id}
          numColumns={GATE_COLUMNS}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.gridEmbedded}
          onEndReached={() => {
            if (nextCursor && !loadingMore) {
              void load({ q: query.trim() || undefined, cursor: nextCursor, append: true });
            }
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={colors.profileSheetText} style={styles.footer} />
            ) : null
          }
          renderItem={({ item }) => (
            <ChildAvatarTile
              child={item}
              size={embeddedTileSize}
              theme="dark"
              variant="netflix"
              selecting={selecting === item.student_id}
              disabled={selecting != null}
              onPress={() => void handleSelect(item)}
            />
          )}
        />
      </View>
    );
  }

  if (loading && items.length === 0) {
    if (!embedded) {
      return (
        <View style={styles.rootFull}>
          <View style={{ height: heroHeight, width: windowWidth }}>
            <SwitchHero width={windowWidth} height={heroHeight} />
          </View>
          <HillHeroTitles
            brand={t('app.name')}
            title={t('parent.switch.title')}
            style={[styles.heroTitles, { top: titleTop }]}
          />
          <View style={[styles.sheetShell, { marginTop: -hill.overlap }]}>
            <ProfileSheetGlass width={windowWidth}>
              <View style={styles.centerSheet}>
                <ActivityIndicator color={colors.profileSheetText} />
                <Text style={[styles.meta, styles.metaDark]}>{t('parent.switch.loading')}</Text>
              </View>
            </ProfileSheetGlass>
          </View>
        </View>
      );
    }
    return (
      <View style={[styles.center, styles.centerEmbedded]}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.meta}>{t('parent.switch.loading')}</Text>
      </View>
    );
  }

  if (!loading && items.length === 0) {
    return (
      <View style={[styles.center, embedded ? styles.centerEmbedded : styles.centerFull]}>
        <Text style={[styles.emptyTitle, embedded ? null : styles.emptyTitleDark]}>
          {t('parent.switch.emptyFrozen')}
        </Text>
      </View>
    );
  }

  if (embedded) {
    return (
      <View style={styles.rootEmbedded}>
        {listHeader}
        <FlatList
          data={items}
          keyExtractor={(item) => item.student_id}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.gridEmbedded}
          onEndReached={() => {
            if (nextCursor && !loadingMore) {
              void load({ q: query.trim() || undefined, cursor: nextCursor, append: true });
            }
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? <ActivityIndicator color={colors.primary} style={styles.footer} /> : null
          }
          renderItem={({ item }) => (
            <ChildAvatarTile
              child={item}
              size={embeddedTileSize}
              selecting={selecting === item.student_id}
              disabled={selecting != null}
              onPress={() => void handleSelect(item)}
            />
          )}
        />
      </View>
    );
  }

  return (
    <View style={styles.rootFull}>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: windowWidth,
          height: heroHeight + hill.overlap,
          zIndex: 0,
        }}
      >
        <SwitchHero width={windowWidth} height={heroHeight + hill.overlap} />
      </View>
      <View style={{ height: heroHeight, width: windowWidth }} />
      <HillHeroTitles
        brand={t('app.name')}
        title={t('parent.switch.title')}
        style={[styles.heroTitles, { top: titleTop }]}
      />
      <View style={[styles.sheetShell, { marginTop: -hill.overlap, paddingBottom: insets.bottom }]}>
        <ProfileSheetGlass width={windowWidth}>
          <View style={styles.gateSheetBody}>
            {error ? (
              <Text style={[styles.error, styles.gateError]}>{error}</Text>
            ) : null}
            {gateGrid}
          </View>
        </ProfileSheetGlass>
      </View>
    </View>
  );
}

type ChildPickerSheetProps = {
  visible: boolean;
  searchEnabled: boolean;
  onClose: () => void;
  onSelected: (child: LinkedChildSummary) => void;
};

export function ChildPickerSheet({
  visible,
  searchEnabled,
  onClose,
  onSelected,
}: ChildPickerSheetProps) {
  const { t } = useTranslation();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={sheetStyles.backdrop}>
        <View style={sheetStyles.panel}>
          {Platform.OS === 'ios' ? (
            <BlurView intensity={glass.blurIntensity} tint="light" style={StyleSheet.absoluteFill} />
          ) : null}
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor:
                  Platform.OS === 'ios' ? glass.sheetFill : glass.chromeFillAndroid,
              },
            ]}
          />
          <View style={sheetStyles.panelInner}>
            <View style={sheetStyles.header}>
              <Text style={sheetStyles.headerTitle}>{t('parent.switch.title')}</Text>
              <Pressable onPress={onClose} accessibilityRole="button">
                <Text style={sheetStyles.close}>{t('common.close')}</Text>
              </Pressable>
            </View>
            <ParentSwitchScreen
              embedded
              searchEnabled={searchEnabled}
              onSelected={(child) => {
                onSelected(child);
                onClose();
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  rootFull: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  heroBackdrop: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.profileSheet,
  },
  heroTitles: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 30,
  },
  sheetShell: {
    flex: 1,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    zIndex: 10,
  },
  sheetGlassPanel: {
    flex: 1,
    overflow: 'hidden',
  },
  sheetFill: {
    ...StyleSheet.absoluteFillObject,
    top: hill.cap - 1,
    backgroundColor: colors.profileSheetGlass,
  },
  sheetGlassContent: {
    flex: 1,
    zIndex: 1,
  },
  gateSheetBody: {
    flex: 1,
    justifyContent: 'center',
    paddingTop: hill.cap + spacing.lg,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  gateGrid: {
    gap: GRID_GAP,
    alignItems: 'center',
  },
  gateError: {
    marginBottom: spacing.md,
  },
  browseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  browseBack: {
    minWidth: 72,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  browseBackLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
  browseTitle: {
    flex: 1,
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
    textAlign: 'center',
  },
  browseList: {
    flex: 1,
    backgroundColor: colors.profileSheet,
  },
  sheetList: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  sheetHeaderInner: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  sheetHeaderEmbedded: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  sheetPrompt: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
    textAlign: 'center',
  },
  search: {
    ...formStyles.input,
    alignSelf: 'stretch',
    minHeight: touch.min,
    backgroundColor: colors.profileSheetInputBg,
    borderColor: colors.profileSheetInputBorder,
    color: colors.profileSheetText,
  },
  searchEmbedded: {
    backgroundColor: colors.surfaceSunken,
    borderColor: colors.border,
    color: colors.text,
  },
  gridFull: {
    gap: GRID_GAP,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: hill.cap * 0.45,
    paddingBottom: spacing.xl,
  },
  gridEmbedded: {
    gap: GRID_GAP,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    alignItems: 'center',
  },
  gridRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: GRID_GAP,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  rootEmbedded: {
    flex: 1,
  },
  footer: { paddingVertical: spacing.md },
  meta: { fontSize: typeScale.link, fontFamily: fonts.regular, color: colors.profileSheetMuted },
  metaDark: { color: colors.profileSheetMuted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  centerFull: { backgroundColor: colors.profileSheet },
  centerEmbedded: { backgroundColor: 'transparent' },
  centerSheet: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingTop: hill.cap * 0.45,
    paddingVertical: spacing.xl,
  },
  emptyTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  emptyTitleDark: { color: colors.profileSheetMuted },
  error: { fontSize: typeScale.link, color: colors.errorOnDark, textAlign: 'center' },
});

const sheetStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.overlayScrim,
  },
  panel: {
    maxHeight: '80%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  panelInner: {
    flex: 1,
    padding: spacing.md,
    minHeight: 360,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  headerTitle: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  close: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primary,
    minHeight: touch.min,
    textAlignVertical: 'center',
  },
});
