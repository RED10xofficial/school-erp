import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import type { AnnouncementSummary, LinkedContactAnnouncementPage } from '../lib/api';
import { listLinkedContactAnnouncementsMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentAnnouncementsScreenProps = {
  onBack: () => void;
};

function formatWhen(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function ParentAnnouncementsScreen({ onBack }: ParentAnnouncementsScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<AnnouncementSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frozen, setFrozen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setFrozen(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.announce.error.load'));
      return false;
    }
    const result = await listLinkedContactAnnouncementsMobile(token);
    if (result.status === 403) {
      setFrozen(true);
      setItems([]);
      return true;
    }
    if (!result.ok) {
      setError(t('parent.announce.error.load'));
      return false;
    }
    const page = result.body as LinkedContactAnnouncementPage;
    setItems(page.data ?? []);
    return true;
  }, [t]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <View style={styles.root}>
      <Pressable
        onPress={onBack}
        style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        accessibilityRole="button"
        accessibilityLabel={t('parent.announce.back')}
        hitSlop={12}
      >
        <Text style={styles.back}>{t('parent.announce.back')}</Text>
      </Pressable>

      <ScrollView
        contentContainerStyle={[
          glassScrollInsets({ tabBar: true, logout: false }),
          styles.scroll,
          { paddingTop: spacing.md },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />
        }
      >
        <Text style={styles.title}>{t('parent.announce.title')}</Text>

        {loading ? (
          <ActivityIndicator color={colors.primary} accessibilityLabel={t('parent.announce.loading')} />
        ) : frozen ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{t('parent.announce.frozen')}</Text>
          </View>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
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
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.comfort,
    minWidth: touch.min,
    justifyContent: 'center',
    zIndex: 2,
  },
  back: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
  scroll: { gap: spacing.md },
  title: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  card: { padding: spacing.md, gap: spacing.sm },
  cardTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  cardMeta: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  cardBody: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetText,
  },
  empty: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  error: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.errorOnDark,
  },
  banner: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningOnDarkBg,
  },
  bannerText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warningOnDark,
  },
});
