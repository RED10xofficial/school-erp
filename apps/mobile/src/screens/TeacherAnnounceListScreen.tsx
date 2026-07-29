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

import { GlassPressable } from '../components/GlassPressable';
import { GlassPanel } from '../components/GlassPanel';
import type { AnnouncementSummary, TeacherAnnouncementPage } from '../lib/api';
import { listTeacherAnnouncementsMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherAnnounceListScreenProps = {
  onBack: () => void;
  onCompose: () => void;
};

function formatWhen(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function TeacherAnnounceListScreen({ onBack, onCompose }: TeacherAnnounceListScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<AnnouncementSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setBlocked(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.announce.error.load'));
      return false;
    }
    const result = await listTeacherAnnouncementsMobile(token);
    if (result.status === 403) {
      setBlocked(true);
      setItems([]);
      return true;
    }
    if (!result.ok) {
      setError(t('teacher.announce.error.load'));
      return false;
    }
    const page = result.body as TeacherAnnouncementPage;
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
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('teacher.announce.back')}
          hitSlop={12}
          style={styles.backHit}
        >
          <Text style={styles.back}>{t('teacher.announce.back')}</Text>
        </Pressable>
        <GlassPressable
          haptic="light"
          onPress={onCompose}
          accessibilityRole="button"
          accessibilityLabel={t('teacher.announce.compose')}
          style={styles.composeHit}
        >
          <Text style={styles.compose}>{t('teacher.announce.compose')}</Text>
        </GlassPressable>
      </View>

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
        <Text style={styles.title}>{t('teacher.announce.title')}</Text>

        {loading ? (
          <ActivityIndicator color={colors.primary} accessibilityLabel={t('teacher.announce.loading')} />
        ) : blocked ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{t('teacher.announce.notClassTeacher')}</Text>
          </View>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : items.length === 0 ? (
          <Text style={styles.empty}>{t('teacher.announce.empty')}</Text>
        ) : (
          items.map((row) => (
            <GlassPanel key={row.id} style={styles.card}>
              <Text style={styles.cardTitle}>{row.title}</Text>
              <Text style={styles.cardMeta}>{formatWhen(row.published_at)}</Text>
              <Text style={styles.cardBody} numberOfLines={3}>
                {row.body}
              </Text>
            </GlassPanel>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.comfort,
    zIndex: 2,
  },
  backHit: {
    minHeight: touch.min,
    minWidth: touch.min,
    justifyContent: 'center',
    paddingRight: spacing.md,
  },
  composeHit: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingLeft: spacing.md,
  },
  back: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
  compose: {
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
