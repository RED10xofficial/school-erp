import { useCallback } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { SkeletonList } from '../components/SkeletonBlock';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { AnnouncementSummary, LinkedContactAnnouncementPage } from '../lib/api';
import { listLinkedContactAnnouncementsMobile } from '../lib/api';
import { parentCacheKey } from '../lib/screen-cache';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type AnnounceCache = {
  frozen: boolean;
  items: AnnouncementSummary[];
};

type ParentAnnouncementsScreenProps = {
  studentId?: string;
  active?: boolean;
  onBack?: () => void;
};

function formatWhen(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function ParentAnnouncementsScreen({
  studentId,
  active = true,
  onBack,
}: ParentAnnouncementsScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const fetcher = useCallback(async (): Promise<AnnounceCache> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');
    const result = await listLinkedContactAnnouncementsMobile(token);
    if (result.status === 403) return { frozen: true, items: [] };
    if (!result.ok) throw new Error('load');
    const page = result.body as LinkedContactAnnouncementPage;
    return { frozen: false, items: page.data ?? [] };
  }, []);

  const { data, loading, refreshing, error, refresh } = useCachedFetch({
    cacheKey: parentCacheKey('announcements', studentId),
    fetcher,
    active,
    enabled: Boolean(studentId),
  });

  const items = data?.items ?? [];
  const frozen = data?.frozen ?? false;

  return (
    <View style={styles.root}>
      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('parent.announce.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('parent.announce.back')}</Text>
        </GlassPressable>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{t('parent.announce.title')}</Text>

          {error ? (
            <GlassPanel style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{t('parent.announce.error.load')}</Text>
            </GlassPanel>
          ) : null}

          {loading ? (
            <SkeletonList count={3} />
          ) : frozen ? (
            <GlassPanel style={styles.banner}>
              <Text style={styles.warningText}>{t('parent.announce.frozen')}</Text>
            </GlassPanel>
          ) : items.length === 0 ? (
            <Text style={styles.empty}>{t('parent.announce.empty')}</Text>
          ) : (
            items.map((row) => (
              <GlassPanel key={row.id} style={styles.card}>
                <Text style={styles.cardTitle}>{row.title}</Text>
                <Text style={styles.cardMeta}>
                  {formatWhen(row.published_at)}
                  {row.author_display_name ? ` · ${row.author_display_name}` : ''}
                </Text>
                <Text style={styles.cardBody}>{row.body}</Text>
              </GlassPanel>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  stack: { gap: spacing.md },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  backLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  banner: { padding: spacing.md },
  card: { padding: spacing.lg, gap: spacing.sm },
  cardTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  cardMeta: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  cardBody: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
    lineHeight: 22,
  },
  empty: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  errorText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
  warningText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warning,
    textAlign: 'center',
  },
});
