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
import type {
  AdminAnnouncementInboxSummary,
  AnnouncementSummary,
  TeacherAnnouncementInboxPage,
  TeacherAnnouncementPage,
} from '../lib/api';
import {
  listTeacherAnnouncementInboxMobile,
  listTeacherAnnouncementsMobile,
} from '../lib/api';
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

function AnnouncementCard({
  title,
  body,
  publishedAt,
  meta,
}: {
  title: string;
  body: string;
  publishedAt: string;
  meta?: string;
}) {
  return (
    <GlassPanel style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardMeta}>
        {formatWhen(publishedAt)}
        {meta ? ` · ${meta}` : ''}
      </Text>
      <Text style={styles.cardBody} numberOfLines={3}>
        {body}
      </Text>
    </GlassPanel>
  );
}

export function TeacherAnnounceListScreen({ onBack, onCompose }: TeacherAnnounceListScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [inboxItems, setInboxItems] = useState<AdminAnnouncementInboxSummary[]>([]);
  const [sentItems, setSentItems] = useState<AnnouncementSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canCompose, setCanCompose] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.announce.error.load'));
      return false;
    }

    const [inboxResult, sentResult] = await Promise.all([
      listTeacherAnnouncementInboxMobile(token),
      listTeacherAnnouncementsMobile(token),
    ]);

    if (!inboxResult.ok) {
      setError(t('teacher.announce.error.load'));
      return false;
    }
    const inboxPage = inboxResult.body as TeacherAnnouncementInboxPage;
    setInboxItems(inboxPage.data ?? []);

    if (sentResult.status === 403) {
      setCanCompose(false);
      setSentItems([]);
      return true;
    }
    if (!sentResult.ok) {
      setError(t('teacher.announce.error.load'));
      return false;
    }
    const sentPage = sentResult.body as TeacherAnnouncementPage;
    setSentItems(sentPage.data ?? []);
    setCanCompose(true);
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

  const empty = inboxItems.length === 0 && sentItems.length === 0;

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
        {canCompose ? (
          <GlassPressable
            haptic="light"
            onPress={onCompose}
            accessibilityRole="button"
            accessibilityLabel={t('teacher.announce.compose')}
            style={styles.composeHit}
          >
            <Text style={styles.compose}>{t('teacher.announce.compose')}</Text>
          </GlassPressable>
        ) : null}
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
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : empty ? (
          <Text style={styles.empty}>{t('teacher.announce.empty')}</Text>
        ) : (
          <>
            {inboxItems.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('teacher.announce.inboxTitle')}</Text>
                {inboxItems.map((row) => (
                  <AnnouncementCard
                    key={row.id}
                    title={row.title}
                    body={row.body}
                    publishedAt={row.published_at}
                    meta={row.author_display_name}
                  />
                ))}
              </View>
            ) : null}
            {sentItems.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('teacher.announce.sentTitle')}</Text>
                {sentItems.map((row) => (
                  <AnnouncementCard
                    key={row.id}
                    title={row.title}
                    body={row.body}
                    publishedAt={row.published_at}
                  />
                ))}
              </View>
            ) : null}
          </>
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
  section: { gap: spacing.md },
  sectionTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetMuted,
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
});
