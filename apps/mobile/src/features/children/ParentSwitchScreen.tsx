import { useCallback, useEffect, useMemo, useState } from 'react';
// code-structure: gate + browse + embedded in one screen; ChildPickerSheet extracted.
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { ChildAvatarTile } from './ChildAvatarTile';
import { ChildSelectCarousel } from './ChildSelectCarousel';
import {
  ContinueArrowIcon,
  PeopleIcon,
  ShieldCheckIcon,
} from './ChildPickerIcons';
import { ClassSyncMark } from '../../ui/brand/ClassSyncMark';
import { GlassButton } from '../../ui/glass/GlassButton';
import { LiquidGlassSplashBase } from '../../ui/brand/LiquidGlassSplashBase';
import { listChildrenMobile, setActiveChildMobile } from '../../api/parent';
import type { LinkedChildSummary, LinkedChildrenPage } from '../../api/parent';
import { getSessionToken } from '../../lib/session';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { LightThemeScope, useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

const GATE_COLUMNS = 2;
const GRID_GAP = spacing.md;

type ParentSwitchScreenProps = {
  searchEnabled: boolean;
  onSelected: (child: LinkedChildSummary) => void;
  embedded?: boolean;
  /** Shown when no child can be selected, so a paused family is not stuck here (F30). */
  onOpenDataRequests?: () => void;
  onOpenCertificates?: () => void;
  onOpenCases?: () => void;
  onLogout?: () => void;
};

type SwitchMode = 'gate' | 'browse';

/** The full-screen gate sits on light-only artwork; inside the sheet it follows the theme. */
export function ParentSwitchScreen(props: ParentSwitchScreenProps) {
  if (props.embedded) return <SwitchContent {...props} />;
  return (
    <LightThemeScope>
      <SwitchContent {...props} />
    </LightThemeScope>
  );
}

function SwitchContent({
  searchEnabled,
  onSelected,
  embedded = false,
  onOpenDataRequests,
  onOpenCertificates,
  onOpenCases,
  onLogout,
}: ParentSwitchScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const [items, setItems] = useState<LinkedChildSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selecting, setSelecting] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [carouselStart, setCarouselStart] = useState(0);
  const [mode, setMode] = useState<SwitchMode>('gate');

  const embeddedTileSize = useMemo(() => {
    const available = windowWidth - spacing.md * 2 - GRID_GAP;
    return Math.min(112, Math.floor(available / GATE_COLUMNS));
  }, [windowWidth]);

  const hasMoreAccounts = items.length > 3 || nextCursor != null;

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

  useEffect(() => {
    if (items.length === 0 || pendingId != null) return;
    const pick = items.length >= 2 ? items[1]! : items[0]!;
    setPendingId(pick.student_id);
    if (items.length >= 3) setCarouselStart(0);
  }, [items, pendingId]);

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

  const gateCarousel = (
    <View style={styles.gateGrid}>
      <ChildSelectCarousel
        items={items}
        selectedId={pendingId}
        selectingId={selecting}
        hasMore={hasMoreAccounts}
        searchLabel={t('parent.switch.searchAccount')}
        startIndex={carouselStart}
        onSelect={(child) => setPendingId(child.student_id)}
        onSearch={() => setMode('browse')}
        onShift={(delta) =>
          setCarouselStart((i) => Math.max(0, Math.min(items.length - 1, i + delta)))
        }
      />
    </View>
  );

  if (!embedded && mode === 'browse') {
    // art=form, lift default — FlatList must not nest inside form ScrollView.
    return (
      <LiquidGlassSplashBase>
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
        {searchEnabled ? (
          <TextInput
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void load({ q: query.trim() || undefined })}
            placeholder={t('parent.switch.search')}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t('parent.switch.search')}
          />
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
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
            loadingMore ? <ActivityIndicator color={colors.primaryAccent} style={styles.footer} /> : undefined
          }
          renderItem={({ item }) => (
            <ChildAvatarTile
              child={item}
              size={embeddedTileSize}
              theme="light"
              variant="netflix"
              selecting={selecting === item.student_id}
              disabled={selecting != null}
              onPress={() => void handleSelect(item)}
            />
          )}
        />
      </LiquidGlassSplashBase>
    );
  }

  if (loading && items.length === 0) {
    if (!embedded) {
      return (
        <LiquidGlassSplashBase lift="form">
          <ClassSyncMark name={t('app.name')} />
          <View style={styles.subtitleRow}>
            <Text style={styles.caption}>{t('parent.switch.title')}</Text>
            <Text style={styles.heart} accessibilityElementsHidden>
              ♥
            </Text>
          </View>
          <ActivityIndicator color={colors.primaryAccent} />
          <Text style={styles.meta}>{t('parent.switch.loading')}</Text>
        </LiquidGlassSplashBase>
      );
    }
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primaryAccent} />
        <Text style={styles.meta}>{t('parent.switch.loading')}</Text>
      </View>
    );
  }

  if (!loading && items.length === 0) {
    if (!embedded) {
      return (
        <LiquidGlassSplashBase lift="form">
          <ClassSyncMark name={t('app.name')} />
          <Text style={styles.emptyTitle}>{t('parent.switch.emptyFrozen')}</Text>
          {onOpenCertificates ? (
            <GlassButton onPress={onOpenCertificates}>{t('parent.certificates.title')}</GlassButton>
          ) : null}
          {onOpenDataRequests ? (
            <GlassButton onPress={onOpenDataRequests}>{t('parent.dataRequests.title')}</GlassButton>
          ) : null}
          {onOpenCases ? <GlassButton onPress={onOpenCases}>{t('cases.title')}</GlassButton> : null}
          {onLogout ? (
            <GlassButton variant="ghost" onPress={onLogout}>
              {t('auth.logout')}
            </GlassButton>
          ) : null}
        </LiquidGlassSplashBase>
      );
    }
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>{t('parent.switch.emptyFrozen')}</Text>
      </View>
    );
  }

  if (embedded) {
    return (
      <View style={styles.rootEmbedded}>
        <Text style={styles.sheetPrompt}>{t('parent.switch.title')}</Text>
        {searchEnabled ? (
          <TextInput
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void load({ q: query.trim() || undefined })}
            placeholder={t('parent.switch.search')}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t('parent.switch.search')}
          />
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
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
            loadingMore ? <ActivityIndicator color={colors.primaryAccent} style={styles.footer} /> : undefined
          }
          renderItem={({ item }) => (
            <ChildAvatarTile
              child={item}
              size={embeddedTileSize}
              theme="light"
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

  return (
    <LiquidGlassSplashBase lift="form">
      <ClassSyncMark name={t('app.name')} compact />
      <View style={styles.subtitleRow}>
        <Text style={styles.caption}>{t('parent.switch.title')}</Text>
        <Text style={styles.heart} accessibilityElementsHidden>
          ♥
        </Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {gateCarousel}
      <GlassButton
        onPress={() => {
          const child = items.find((c) => c.student_id === pendingId) ?? items[0];
          if (child) void handleSelect(child);
        }}
        loading={selecting != null}
        disabled={items.length === 0}
        style={styles.continueBtn}
      >
        <View style={styles.continueRow}>
          <View style={styles.continueArrowCircle}>
            <ContinueArrowIcon />
          </View>
          <Text style={styles.continueLabel}>{t('parent.switch.continue')}</Text>
        </View>
      </GlassButton>
      <View style={styles.secureRow}>
        <ShieldCheckIcon />
        <Text style={styles.secure}>{t('parent.switch.secure')}</Text>
      </View>
      <Pressable
        onPress={() => setMode('browse')}
        accessibilityRole="button"
        accessibilityLabel={t('parent.switch.manage')}
        style={styles.manage}
      >
        <PeopleIcon />
        <View style={styles.manageCopy}>
          <Text style={styles.manageTitle}>{t('parent.switch.manage')}</Text>
          <Text style={styles.manageHint}>{t('parent.switch.manageHint')}</Text>
        </View>
      </Pressable>
    </LiquidGlassSplashBase>
  );
}

/** Re-export — F22 snapshot still looks for this symbol here. */
export { SearchChildTile } from './ChildAvatarTile';


const useStyles = createThemedStyles(({ colors, glass }) => ({
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  caption: {
    fontFamily: fonts.regular,
    fontSize: typeScale.input,
    color: colors.textMuted,
    textAlign: 'center',
  },
  heart: {
    fontSize: typeScale.caption,
    color: colors.primaryAccent,
    marginTop: 1,
  },
  gateGrid: {
    gap: GRID_GAP,
    alignItems: 'center',
    alignSelf: 'stretch',
    marginTop: spacing.sm,
  },
  gridRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: GRID_GAP,
    justifyContent: 'center',
    alignItems: 'flex-start',
    width: '100%',
  },
  gridRowCentered: {
    justifyContent: 'center',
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
    color: colors.primaryAccent,
  },
  browseTitle: {
    flex: 1,
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.text,
    textAlign: 'center',
  },
  browseList: { flex: 1 },
  search: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    minHeight: touch.min,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    backgroundColor: glass.fieldFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  gridEmbedded: {
    gap: GRID_GAP,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    alignItems: 'center',
  },
  rootEmbedded: { flex: 1, gap: spacing.md },
  sheetPrompt: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  footer: { paddingVertical: spacing.md },
  meta: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceWarm,
  },
  emptyTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  error: {
    fontSize: typeScale.link,
    color: colors.error,
    textAlign: 'center',
  },
  continueBtn: {
    marginTop: spacing.md,
  },
  continueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    width: '100%',
  },
  continueArrowCircle: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.primaryForeground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueLabel: {
    color: colors.primaryForeground,
    fontSize: 17,
    fontFamily: fonts.semibold,
    letterSpacing: 0.2,
  },
  secureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: -4,
  },
  secure: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textTertiary,
    textAlign: 'center',
  },
  manage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touch.min,
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: glass.chromeBorder,
  },
  manageCopy: {
    alignItems: 'flex-start',
    gap: 2,
  },
  manageTitle: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
  },
  manageHint: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
}));
